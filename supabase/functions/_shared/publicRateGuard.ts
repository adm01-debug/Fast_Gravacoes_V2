// Guarda de volume para Edge Function PÚBLICA (verify_jwt = false), onde o
// teto por IP é a primeira e única barreira contra um cliente anônimo.
//
// As três peças vêm do csp-report (a outra function anônima do repo), que já
// as tinha locais em csp-report/index.ts; aqui ficam em _shared para serem
// reaproveitadas e testadas fora do runtime Deno:
//
//   1. getClientIp — ÚLTIMO IP do X-Forwarded-For. O primeiro é escrito pelo
//      cliente: com ele, trocar o header a cada requisição dá um bucket novo
//      e desliga o teto. sanitizeIp() continua pegando split(",")[0] para os
//      callers atrás de verify_jwt; aqui o header já chega resolvido.
//   2. createInboundThrottle — contador EM MEMÓRIA (por isolate, não durável)
//      consultado ANTES de qualquer ida ao banco. Sem ele, cada requisição de
//      um flood anônimo vira uma RPC + linhas em rate_limit_logs: escrita sem
//      teto na produção.
//   3. guardPublicRequest — reserva atômica do par per-IP + global
//      (rate_limit_check_and_record_pair): requisição negada não grava NADA.
//
// Diferença deliberada em relação a checkRateLimit: aqui NÃO há fail-open
// silencioso. Quando o teto não pode ser consultado, o resultado é
// `unavailable` com o motivo, e quem chama decide — numa function pública com
// a chave de serviço, seguir em frente sem teto e sem sinal é inaceitável.

import { sanitizeIp, tooManyRequests } from "./rateLimit.ts";

// deno-lint-ignore no-explicit-any
type Supa = any;

/**
 * IP real de quem chamou. Premissa MEDIDA em producao (23/12/2026, DP e Gifts),
 * nao suposta:
 *   - `cf-connecting-ip` traz o IP real; a Cloudflare responde 403 a quem tenta
 *     forja-lo. E a primeira escolha.
 *   - `x-forwarded-for` chega como "IP real, ..., proxy interno": o ULTIMO item
 *     e um intermediario que muda a cada chamada. Usado como chave, o teto por
 *     IP nunca acumula e o bloqueio de IP deixa de reconhecer a pessoa.
 *   - Um `x-forwarded-for` escrito pelo cliente NAO altera o primeiro item,
 *     entao o primeiro e o endereco real.
 * Mesma ordem de Departamento_Pessoal_V3/supabase/functions/_shared/clientIp.ts.
 */
export function getClientIp(req: Request): string | null {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() ?? null;
}

export type InboundThrottle = (key: string, max: number) => boolean;

/**
 * Janela fixa em memória, por isolate. Cada function cria a sua (o estado não
 * pode ser compartilhado entre endpoints) e os testes criam uma por caso.
 * Retorna true quando a chave passou de `max` na janela.
 */
export function createInboundThrottle(windowMs = 60_000): InboundThrottle {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (key: string, max: number): boolean => {
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (hits.size > 50_000) {
      for (const [k, v] of hits) {
        if (now >= v.resetAt) hits.delete(k);
      }
    }
    return entry.count > max;
  };
}

export type RateGuardBucket = "memory-global" | "memory-ip" | "per-ip" | "global";

export type RateGuardOutcome =
  | { kind: "allowed" }
  | { kind: "limited"; response: Response; bucket: RateGuardBucket }
  | { kind: "unavailable"; reason: string };

export interface PublicRateGuardOptions {
  /** Bucket durável por IP. */
  endpoint: string;
  /** Bucket durável agregado (ip_address = 0.0.0.0; INET não aceita 'global'). */
  globalEndpoint: string;
  perIpMax: number;
  globalMax: number;
  /** Tetos em memória, cobrados antes de qualquer ida ao banco. */
  memoryIpMax: number;
  memoryGlobalMax: number;
  throttle: InboundThrottle;
  corsHeaders: Record<string, string>;
  windowSeconds?: number;
  requestId?: string;
}

/**
 * Memória primeiro (zero ida ao banco), depois o par durável per-IP + global.
 * Nunca falha aberta em silêncio: erro de infra, RPC ausente ou exceção viram
 * `unavailable`, com o motivo, para quem chama decidir e registrar.
 */
export async function guardPublicRequest(
  supabase: Supa,
  req: Request,
  opts: PublicRateGuardOptions,
): Promise<RateGuardOutcome> {
  const windowSeconds = opts.windowSeconds ?? 60;
  const ipKey = sanitizeIp(getClientIp(req));

  // Teto em memória ANTES do banco: um flood anônimo para de gerar escrita.
  if (opts.throttle(`${opts.globalEndpoint}|inbound-global`, opts.memoryGlobalMax)) {
    return {
      kind: "limited",
      bucket: "memory-global",
      response: tooManyRequests(opts.memoryGlobalMax, windowSeconds, opts.corsHeaders, opts.requestId),
    };
  }
  if (opts.throttle(`${opts.endpoint}|inbound-ip:${ipKey}`, opts.memoryIpMax)) {
    return {
      kind: "limited",
      bucket: "memory-ip",
      response: tooManyRequests(opts.memoryIpMax, windowSeconds, opts.corsHeaders, opts.requestId),
    };
  }

  try {
    const { data: code, error } = await supabase.rpc("rate_limit_check_and_record_pair", {
      p_per_ip_endpoint: opts.endpoint,
      // sanitizeIp garante inet válido — XFF malformado quebraria o cast.
      p_ip: ipKey,
      p_per_ip_max: opts.perIpMax,
      p_global_endpoint: opts.globalEndpoint,
      p_global_max: opts.globalMax,
      p_window_seconds: windowSeconds,
    });

    if (error) {
      return { kind: "unavailable", reason: `rpc error: ${error.message ?? String(error)}` };
    }
    if (typeof code !== "number") {
      return { kind: "unavailable", reason: `rpc retornou ${typeof code}` };
    }

    if (code === 1) {
      return {
        kind: "limited",
        bucket: "per-ip",
        response: tooManyRequests(opts.perIpMax, windowSeconds, opts.corsHeaders, opts.requestId),
      };
    }
    if (code === 2) {
      return {
        kind: "limited",
        bucket: "global",
        response: tooManyRequests(opts.globalMax, windowSeconds, opts.corsHeaders, opts.requestId),
      };
    }
    return { kind: "allowed" };
  } catch (e) {
    return { kind: "unavailable", reason: `exceção: ${e instanceof Error ? e.message : String(e)}` };
  }
}
