// Recebe relatórios de violação de CSP (report-uri) e persiste em
// csp_violation_reports. Browsers POSTam sem Authorization, então esta é a
// única function com verify_jwt = false (ver config.toml) — a camada de
// defesa é: schema zod estrito + rate limit por IP + insert via service role
// (tabela sem policy de INSERT para anon/auth).

import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
// (schema mantido local e não em _shared/validation.ts para evitar conflito
// de merge com o PR que adiciona schemas novos no mesmo arquivo)
import {
  checkRateLimit,
  isRateLimitSaturated,
  sanitizeIp,
  tooManyRequests,
} from "../_shared/rateLimit.ts";
import { getOrCreateRequestId } from "../_shared/logger.ts";
// A.16.63: os erros desta function respondiam {error:"..."} — sem codigo e sem
// requestId para cruzar com o log. jsonError e o envelope canonico do repo:
// { ok:false, error:{code,message}, meta:{requestId} } (ver _shared/auth.ts:61).
import { jsonError } from "../_shared/auth.ts";
import { camposDeZod } from "../_shared/contractError.ts";
import { cspReportSchema } from "../_shared/validation.ts";

// Último IP do XFF é o que o ingress anexou — o primeiro pode ser forjado
// pelo cliente e driblaria o rate limit por IP.
function getClientIp(req: Request): string | null {
  // Ultimo IP do X-Forwarded-For: e o que o ingress anexou. O primeiro vem do
  // cliente e pode ser qualquer coisa. Mesma regra de _shared/publicRateGuard.
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const last = fwd.split(",").pop()?.trim();
    if (last) return last;
  }
  return req.headers.get("x-real-ip")?.trim() ?? null;
}
// Relatórios CSP reais têm < 4 KB. O schema não usa passthrough, então o zod
// descarta campos extras — o `raw` persistido fica limitado aos campos
// declarados com max() próprio.
const MAX_BODY_BYTES = 16 * 1024;

// Throttle grosso pré-parse EM MEMÓRIA (por isolate, não-durável): um flood
// público sustentado não pode virar volume de escrita em rate_limit_logs —
// cada request admitida por bucket durável grava 2 linhas, e a 1800/min isso
// seria ~5M linhas/dia só de tráfego malformado. Após o parse, os buckets
// duráveis (rejected/accepted) seguem cobrindo per-IP e global.
const INBOUND_WINDOW_MS = 60_000;
const inboundHits = new Map<string, { count: number; resetAt: number }>();

function inboundThrottle(key: string, max: number): boolean {
  const now = Date.now();
  let entry = inboundHits.get(key);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + INBOUND_WINDOW_MS };
    inboundHits.set(key, entry);
  }
  entry.count += 1;
  if (entry.count > max) return true;
  if (inboundHits.size > 50_000) {
    for (const [k, v] of inboundHits) {
      if (now >= v.resetAt) inboundHits.delete(k);
    }
  }
  return false;
}

// Reserva atômica do par per-IP+global (RPC rate_limit_check_and_record_pair):
// os dois counts são avaliados sob advisory locks e as duas linhas inserem
// juntas — request negada não grava NADA em nenhum bucket. Nenhuma ordenação
// de chamadas separadas resolve os dois modos de falha ao mesmo tempo:
// global-primeiro cobra a cota agregada de requests que o per-IP rejeitaria;
// per-IP-primeiro grava linhas sem teto depois do global saturado.
// Fallback (RPC não deployada): peek read-only no global + duas reservas.
async function guardedRateLimitPair(
  supabase: Parameters<typeof checkRateLimit>[0],
  ip: string | null,
  perIpEndpoint: string,
  perIpMax: number,
  globalEndpoint: string,
  globalMax: number,
  corsHeaders: Record<string, string>,
  requestId?: string,
): Promise<Response | null> {
  try {
    const { data: code, error: rpcError } = await supabase.rpc(
      "rate_limit_check_and_record_pair",
      {
        p_per_ip_endpoint: perIpEndpoint,
        // sanitizeIp garante inet válido — um XFF malformado quebraria o
        // cast do parâmetro e derrubaria a request pro fallback não-atômico.
        p_ip: sanitizeIp(ip),
        p_per_ip_max: perIpMax,
        p_global_endpoint: globalEndpoint,
        p_global_max: globalMax,
        p_window_seconds: 60,
      },
    );
    if (!rpcError && typeof code === "number") {
      if (code === 1) return tooManyRequests(perIpMax, 60, corsHeaders, requestId);
      if (code === 2) return tooManyRequests(globalMax, 60, corsHeaders, requestId);
      return null;
    }
  } catch {
    // cai no fallback abaixo
  }

  // Fallback: peek read-only (saturado → 429 sem gravar nada) → per-IP →
  // global. Mantém as duas propriedades principais enquanto a migration
  // do par não está aplicada.
  if (await isRateLimitSaturated(supabase, {
    endpoint: globalEndpoint,
    identity: { ip: "0.0.0.0" },
    max: globalMax,
    windowSeconds: 60,
  })) {
    return tooManyRequests(globalMax, 60, corsHeaders, requestId);
  }
  const limited = await checkRateLimit(supabase, {
    endpoint: perIpEndpoint,
    identity: { ip },
    max: perIpMax,
    windowSeconds: 60,
    corsHeaders,
    requestId,
  });
  if (limited) return limited;
  return checkRateLimit(supabase, {
    endpoint: globalEndpoint,
    identity: { ip: "0.0.0.0" }, // ip_address é INET — 'global' quebraria o cast
    max: globalMax,
    windowSeconds: 60,
    corsHeaders,
    requestId,
  });
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);

  if (req.method !== "POST") {
    return jsonError("METHOD_NOT_ALLOWED", "Use POST.", { requestId, corsHeaders, status: 405 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const tooLarge = () =>
    jsonError("PAYLOAD_TOO_LARGE", `Relatorio maior que ${MAX_BODY_BYTES} bytes.`, {
      requestId,
      corsHeaders,
      status: 413,
    });

  // Rejeição precoce quando o cliente declara o tamanho — evita bufferizar
  // um body gigante só para descartá-lo.
  const declaredLength = Number(req.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return tooLarge();

  // Throttle grosso ANTES de ler/parsear o body, em memória: primeira linha
  // de defesa contra flood sem custo de escrita no banco. Os buckets
  // duráveis abaixo ficam com cotas próprias e mais apertadas.
  const clientIp = getClientIp(req);
  if (
    inboundThrottle("inbound-global", 1800) ||
    inboundThrottle(`inbound:${sanitizeIp(clientIp)}`, 300)
  ) {
    return tooManyRequests(300, 60, corsHeaders, requestId);
  }

  // Leitura streamada com teto: cobre chunked/sem Content-Length sem
  // materializar o body inteiro na memória da function.
  let body: unknown;
  try {
    const reader = req.body?.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > MAX_BODY_BYTES) {
          await reader.cancel();
          return tooLarge();
        }
        chunks.push(value);
      }
    }
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    body = JSON.parse(new TextDecoder().decode(merged));
  } catch {
    return jsonError("INVALID_JSON", "Corpo nao e JSON valido.", { requestId, corsHeaders, status: 400 });
  }

  const parsed = cspReportSchema.safeParse(body);
  if (!parsed.success) {
    // Formato unico de falha de validacao (422 + code/message/fields). Aqui a v2
    // e o padrao porque quem chama e o proprio navegador (nao le o corpo) e o
    // envelope que ja saia daqui era `{ok:false, error:{code,message}}` — a v1
    // (400 + `{error}`) seria uma regressao de forma.
    // Valida por schema (como todo endpoint), mas responde no envelope canonico
    // deste arquivo: a regra `csp-report-envelope-canonico`
    // (scripts/audit/regras.json) e o teste A.16.63
    // (src/test/cspReportEnvelope.test.ts) exigem que TODO erro daqui saia por
    // `jsonError`, com os cinco codigos e os cinco status. Quem chama e a
    // Reporting API do navegador, que descarta o corpo — e `details` leva a
    // mesma lista de campos que o 422 levaria.
    return jsonError("INVALID_CSP_REPORT", "Relatorio CSP invalido.", {
      requestId,
      corsHeaders,
      status: 400,
      details: camposDeZod(parsed.error, body),
    });
  }

  // Vercel preview deploys herdam o mesmo vercel.json e reportam para este
  // coletor de produção — poluem a telemetria e não podem consumir a cota de
  // produção. CSP_REPORT_ALLOWED_HOSTS (vírgula-separado) restringe a origem:
  // relatório de host fora da lista é descartado com 204 — mas antes passa
  // por um bucket per-IP PRÓPRIO ('csp-report-rejected'), que throttles o
  // spam sem cobrar a cota de produção. Sem a env, o filtro NÃO fica inerte:
  // previews (*.vercel.app) e localhost são rejeitados por padrão — quem
  // serve produção num subdomínio .vercel.app precisa declarar a env.
  const allowedHosts = (Deno.env.get("CSP_REPORT_ALLOWED_HOSTS") ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const reportHost = (() => {
    try {
      return new URL(parsed.data["csp-report"]["document-uri"] ?? "").hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  const hostRejected = allowedHosts.length > 0
    ? !allowedHosts.some((h) => reportHost === h || reportHost.endsWith("." + h))
    : reportHost.endsWith(".vercel.app") ||
      reportHost === "localhost" ||
      reportHost.endsWith(".localhost");
  if (hostRejected) {
    const rejectedLimited = await guardedRateLimitPair(
      supabase,
      clientIp,
      "csp-report-rejected",
      120,
      "csp-report-rejected-global",
      600,
      corsHeaders,
      requestId,
    );
    if (rejectedLimited) return rejectedLimited;
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const limited = await guardedRateLimitPair(
    supabase,
    clientIp,
    "csp-report",
    120,
    "csp-report-global",
    300,
    corsHeaders,
    requestId,
  );
  if (limited) return limited;

  const report = parsed.data["csp-report"];

  // original_policy já vai para a coluna própria; tirar do raw evita
  // duplicar o maior campo do payload (até 4 KiB) em JSONB.
  const { "csp-report": rawReport } = parsed.data;
  const { "original-policy": _originalPolicy, ...rawTrimmed } = rawReport;

  // Insert atômico com dedupe: a RPC faz verificação + insert numa única
  // transação com advisory lock por assinatura (mesma página + diretiva +
  // uri bloqueada + origem + disposition na última hora → duplicata). Sem
  // esse teto de volume, floods repetidos encheriam a tabela muito antes da
  // retenção de 14 dias agir; o lock fecha a janela check-then-insert que
  // deixava rajadas concorrentes idênticas passarem juntas.
  const { data: inserted, error } = await supabase.rpc("insert_csp_report_dedup", {
    p_document_uri: report["document-uri"] ?? null,
    p_referrer: report.referrer ?? null,
    p_violated_directive: report["violated-directive"] ?? null,
    p_effective_directive: report["effective-directive"] ?? null,
    p_original_policy: report["original-policy"] ?? null,
    p_blocked_uri: report["blocked-uri"] != null ? String(report["blocked-uri"]) : null,
    p_source_file: report["source-file"] ?? null,
    p_line_number: report["line-number"] ?? null,
    p_column_number: report["column-number"] ?? null,
    p_status_code: report["status-code"] ?? null,
    p_disposition: report.disposition ?? null,
    p_user_agent: req.headers.get("user-agent")?.slice(0, 512) ?? null,
    p_raw: { "csp-report": rawTrimmed },
  });

  if (inserted === false) {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (error) {
    console.error("[csp-report] insert failed", requestId, error.message);
    // A mensagem crua do banco nao sai na resposta: este endpoint e publico
    // (verify_jwt = false) e o detalhe fica so no log, pelo requestId.
    return jsonError("STORE_FAILED", "Nao foi possivel gravar o relatorio.", {
      requestId,
      corsHeaders,
      status: 500,
    });
  }

  return new Response(null, { status: 204, headers: corsHeaders });
});
