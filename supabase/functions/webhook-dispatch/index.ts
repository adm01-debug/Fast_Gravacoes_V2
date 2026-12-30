// ============================================================================
// INT-01 ? entrega dos webhooks cadastrados pelo cliente
// ============================================================================
// A tela de Integracoes prometia "notificacoes em tempo real" e nao tinha
// quem enviasse nada. O banco enfileira (trigger em `jobs` -> funcao
// `enfileirar_webhook`); esta funcao pega a fila e entrega.
//
// Roda por cron (CRON_SECRET) e tambem pode ser disparada a mao pela tela
// "Testar" do proprio cadastro (sessao de usuario). Nao envia nada de outro
// cliente: a fila e global do workspace, como o resto do sistema.
//
// Cada entrega e assinada com HMAC-SHA256 do corpo usando o segredo do
// endpoint, no cabecalho `X-Fast-Signature: sha256=<hex>`. O cliente confere
// do lado dele que a chamada veio daqui e nao de um terceiro.
// ============================================================================
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { requireUserOrCronSecret } from '../_shared/cronAuth.ts';
import { authenticate } from '../_shared/auth.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { assertMethod } from '../_shared/http.ts';
import { createLogger, getOrCreateRequestId } from '../_shared/logger.ts';

const MAX_ENTREGAS_POR_RODADA = 25;
const TIMEOUT_MS = 8000;

async function assinar(segredo: string, corpo: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(segredo),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const assinatura = await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(corpo));
  return [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const naoPermitido = assertMethod(req, ['POST'], getCorsHeaders(req));
  if (naoPermitido) return naoPermitido;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: 'webhook-dispatch', requestId });

  const naoAutorizado = await requireUserOrCronSecret(req, {
    supabaseUrl: Deno.env.get('SUPABASE_URL')!,
    supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
    corsHeaders: getCorsHeaders(req),
  });
  if (naoAutorizado) return naoAutorizado;

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Teto só para o disparo manual ("Testar" na tela): o Bearer do cron
  // (service_role) não resolve sessão e segue sem limite.
  if (req.headers.get('Authorization')) {
    const auth = await authenticate(req, {
      supabaseUrl: Deno.env.get('SUPABASE_URL')!,
      supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
      requestId,
      corsHeaders: getCorsHeaders(req),
    });
    if (auth.ok) {
      const limitado = await checkRateLimit(supabase, {
        endpoint: 'webhook-dispatch',
        identity: { userId: auth.ctx.userId, email: auth.ctx.email },
        max: 60,
        windowSeconds: 3600,
        corsHeaders: getCorsHeaders(req),
        requestId,
      });
      if (limitado) {
        log.warn('rate_limited', { userId: auth.ctx.userId });
        return limitado;
      }
    }
  }

  try {
    const { data: pendentes, error } = await supabase
      .from('webhook_deliveries')
      .select('id, endpoint_id, evento, payload, tentativas')
      .in('status', ['pendente', 'tentando', 'falhou'])
      .lte('proxima_tentativa', new Date().toISOString())
      .order('proxima_tentativa', { ascending: true })
      .limit(MAX_ENTREGAS_POR_RODADA);

    if (error) throw error;
    if (!pendentes?.length) {
      return new Response(JSON.stringify({ entregas: 0 }), {
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const ids = [...new Set(pendentes.map((d) => d.endpoint_id))];
    const { data: endpoints, error: erroEndpoints } = await supabase
      .from('webhook_endpoints')
      .select('id, url, segredo, ativo')
      .in('id', ids);
    if (erroEndpoints) throw erroEndpoints;

    const porId = new Map((endpoints ?? []).map((e) => [e.id, e]));
    const envios = await Promise.all(
      pendentes.map(async (d) => {
        const ep = porId.get(d.endpoint_id);
        if (!ep || !ep.ativo) {
          await fechar(supabase, d.id, 0, 'Destino desativado ou removido', 0);
          return false;
        }
        const corpo = JSON.stringify({
          evento: d.evento,
          entregue_por: 'Fast Gravacoes',
          dados: d.payload,
        });
        const assinatura = await assinar(ep.segredo as string, corpo);

        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
        try {
          const resp = await fetch(ep.url as string, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Fast-Signature': `sha256=${assinatura}`,
              'X-Fast-Event': d.evento,
            },
            body: corpo,
            signal: ctrl.signal,
          });
          await fechar(supabase, d.id, resp.status, resp.ok ? null : `HTTP ${resp.status}`);
          return resp.ok;
        } catch (e) {
          const motivo = e instanceof Error ? e.message : 'falha de rede';
          await fechar(supabase, d.id, 0, motivo);
          return false;
        } finally {
          clearTimeout(timer);
        }
      }),
    );

    const entregues = envios.filter(Boolean).length;
    log.info(`rodada de webhooks: ${pendentes.length} na fila, ${entregues} entregues`);
    return new Response(
      JSON.stringify({ entregas: pendentes.length, entregues }),
      { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    // O detalhe vai so para o log; o corpo da resposta nao expoe mensagem interna.
    log.error('falha ao despachar webhooks', e);
    return new Response(JSON.stringify({ error: 'Falha ao despachar webhooks' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});

async function fechar(
  supabase: SupabaseClient,
  deliveryId: string,
  statusCode: number,
  erro: string | null,
  maxTentativas = 5,
) {
  await supabase.rpc('registrar_entrega_webhook', {
    p_delivery_id: deliveryId,
    p_status_code: statusCode,
    p_erro: erro,
    p_max_tentativas: maxTentativas,
  });
}
