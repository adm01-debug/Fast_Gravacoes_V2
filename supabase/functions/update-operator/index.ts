import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { updateOperatorSchema } from '../_shared/validation.ts';
import {
  camposDeZod,
  respostaDeContratoInvalido,
  respostaDeJsonInvalido,
  resolverVersaoDeContrato,
  respostaDeVersaoNaoSuportada,
} from '../_shared/contractError.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { createLogger, getOrCreateRequestId, withRequestId } from '../_shared/logger.ts';
import { authenticate, requireElevatedAal2 } from '../_shared/auth.ts';

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: 'update-operator', requestId });
  const cors = withRequestId(getCorsHeaders(req), requestId);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;

    const supabaseAdmin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Etapas 26-27 do plano-50: middleware comum substitui a verificacao
    // manual duplicada (header -> getUser -> role lookup -> gate).
    const auth = await authenticate(req, {
      supabaseUrl,
      supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
      requestId,
      corsHeaders: cors,
    });
    if (!auth.ok) {
      log.warn('auth.rejected');
      return auth.response;
    }

    // Editar operadores e operacao administrativa — mesmo criterio do
    // create-operator: papel elevado (coordinator/admin) E sessao AAL2.
    const guard = requireElevatedAal2(
      auth.ctx,
      { requestId, corsHeaders: cors },
      ['coordinator', 'admin'],
    );
    if (guard) {
      log.warn('guard.rejected', { roles: auth.ctx.roles, aal: auth.ctx.aal });
      return guard;
    }

    // Etapa 065: create-operator ja tinha teto e update-operator nao. Mesmo
    // teto e mesma janela, por usuario que pede a edicao.
    const rateLimited = await checkRateLimit(supabaseAdmin, {
      endpoint: 'update-operator',
      identity: { userId: auth.ctx.userId, email: auth.ctx.email },
      max: 10,
      windowSeconds: 3600,
      corsHeaders: cors,
      requestId,
    });
    if (rateLimited) {
      log.warn('rate_limited', { userId: auth.ctx.userId });
      return rateLimited;
    }

    // Formato unico de falha de validacao: 422 com code/message/fields por
    // padrao, e o 400 com `{error}` de antes para quem mandar
    // `x-contract-version: 1`.
    const resolucao = resolverVersaoDeContrato(req);
    if (resolucao.versao === null) {
      return respostaDeVersaoNaoSuportada(resolucao.valorRecebido, { corsHeaders: cors, requestId });
    }
    const ctxContrato = { corsHeaders: cors, requestId, contractVersion: resolucao.versao };
    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object') {
      return respostaDeJsonInvalido(ctxContrato, 'Corpo da requisição inválido');
    }
    const parsed = updateOperatorSchema.safeParse(rawBody);
    if (!parsed.success) {
      return respostaDeContratoInvalido({
        campos: camposDeZod(parsed.error, rawBody),
        ctx: ctxContrato,
        mensagemLegada: parsed.error.issues[0]?.message ?? 'Corpo inválido',
      });
    }
    const { operator_id, full_name, phone } = parsed.data;

    // Etapa 065: sem esta conferencia, a funcao atualizava `profiles` de
    // QUALQUER usuario pelo id — inclusive de um gestor ou admin — usando a
    // chave de servico, que ignora RLS. Ela existe para editar operador.
    const { data: alvo, error: alvoError } = await supabaseAdmin
      .from('user_roles')
      .select('user_id')
      .eq('user_id', operator_id)
      .eq('role', 'operator')
      .eq('is_active', true)
      .maybeSingle();

    if (alvoError) {
      log.error('target.lookup_failed', { reason: alvoError.message });
      return new Response(JSON.stringify({ error: 'Erro ao validar o operador' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    if (!alvo) {
      log.warn('target.not_operator', { operatorId: operator_id });
      return new Response(JSON.stringify({ error: 'O usuário informado não é um operador ativo' }), {
        status: 404,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    log.info('operator.update', { operatorId: operator_id });

    // Update profile
    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({
        full_name: full_name.trim(),
        phone: phone?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', operator_id);

    if (updateError) {
      log.error('profile.update_failed', { reason: updateError.message });
      return new Response(JSON.stringify({ error: 'Erro ao atualizar operador' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    log.info('operator.updated');

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    log.error('unhandled', { reason: String(error) });
    return new Response(JSON.stringify({ error: 'Erro interno do servidor' }), {
      status: 500,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }
});
