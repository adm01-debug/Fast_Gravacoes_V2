import { supabase } from '@/integrations/supabase/client';
import { CircuitBreaker, CircuitOpenError } from '@/lib/circuitBreaker';
import { logger } from '@/lib/logger';

/**
 * fetch() wrapper for calling Supabase Edge Functions directly via their
 * `/functions/v1/<name>` URL (needed when `supabase.functions.invoke` doesn't
 * fit, e.g. query-string driven actions). Unlike a bare fetch with only the
 * `apikey` header, this forwards the current user's session access token as
 * `Authorization: Bearer <token>` so functions that check caller identity
 * (role-gated admin actions, etc.) actually receive it instead of running
 * unauthenticated.
 */
/**
 * Um breaker por funcao: se `foo` esta fora, `bar` continua funcionando.
 * Abre apos 5 falhas de servidor/rede e tenta recuperar em 30s.
 */
const breakers = new Map<string, CircuitBreaker>();

function breakerFor(path: string): CircuitBreaker {
  const key = path.split('?')[0];
  let breaker = breakers.get(key);
  if (!breaker) {
    breaker = new CircuitBreaker({ name: key, failureThreshold: 5, resetTimeout: 30_000 });
    breakers.set(key, breaker);
  }
  return breaker;
}

/** Teto de espera antes de repetir uma chamada que pediu `Retry-After`. */
const RETRY_AFTER_MAX_MS = 10_000;

/**
 * A.13.80: le o `Retry-After` (segundos ou data HTTP) devolvido pelas edge
 * functions de rate limit. Devolve null quando ausente ou invalido.
 */
export function parseRetryAfterMs(value: string | null, agora = Date.now()): number | null {
  if (!value) return null;
  const segundos = Number(value);
  if (Number.isFinite(segundos) && segundos >= 0) return segundos * 1000;
  const data = Date.parse(value);
  if (Number.isNaN(data)) return null;
  return Math.max(0, data - agora);
}

export async function edgeFunctionFetch(
  path: string,
  init: RequestInit = {},
  { respostaCrua = false }: { respostaCrua?: boolean } = {},
): Promise<Response> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    // A.13.80: correlaciona a chamada do app com o log da edge function.
    'x-request-id': typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };

  // Sonda de saúde: o 5xx é a própria resposta, não lança nem conta no circuito.
  if (respostaCrua) return fetch(`${supabaseUrl}/functions/v1/${path}`, { ...init, headers });

  const breaker = breakerFor(path);
  try {
    return await breaker.execute(async () => {
      const url = `${supabaseUrl}/functions/v1/${path}`;
      let response = await fetch(url, { ...init, headers });
      // 5xx = funcao fora do ar: conta para o breaker. 4xx e resposta valida
      // do servidor (validacao, permissao) e nao deve derrubar o circuito.
      if (response.status >= 500) {
        // 503 com corpo de saude responde a pergunta que o chamador fez (ex.:
        // "o assistente tem provedor?"). Antes o erro era lancado antes de
        // alguem ler o corpo e a tela dizia "Instavel" em vez de "sem IA".
        const detalhe = await response.clone().json().catch(() => null) as
          | { provedor_configurado?: unknown; ok?: unknown }
          | null;
        if (typeof detalhe?.provedor_configurado === 'boolean' || typeof detalhe?.ok === 'boolean') {
          return response;
        }
        throw new Error(`Edge function ${path} respondeu ${response.status}`);
      }
      // A.13.80: 429 com Retry-After curto (limite temporario) e repetido uma
      // vez depois do tempo pedido pelo servidor. Acima do teto, devolve o 429
      // para a tela mostrar a mensagem em vez de prender a chamada.
      if (response.status === 429) {
        const espera = parseRetryAfterMs(response.headers.get('Retry-After'));
        if (espera !== null && espera <= RETRY_AFTER_MAX_MS) {
          await new Promise((resolve) => setTimeout(resolve, espera));
          response = await fetch(url, { ...init, headers });
          if (response.status >= 500) {
            throw new Error(`Edge function ${path} respondeu ${response.status}`);
          }
        }
      }
      return response;
    });
  } catch (error) {
    if (error instanceof CircuitOpenError) {
      // Circuito aberto: devolve 503 sintetico. Quem ja trata `!response.ok`
      // continua funcionando sem alteracao.
      logger.warn(`Circuit breaker aberto para ${path}`, undefined, 'edgeFunctionFetch');
      return new Response(
        JSON.stringify({ error: 'Servico indisponivel. Tente novamente em instantes.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw error;
  }
}
