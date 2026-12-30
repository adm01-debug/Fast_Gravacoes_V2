// Health Monitor — cron-triggered watcher that polls internal health-check
// and forwards degraded/failed states to Sentry (via Store API) and the
// security_events table for auditing.
//
// Schedule via pg_cron every 5 minutes. Secure via CRON_SECRET header.

import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId } from "../_shared/logger.ts";
import { requireCronSecret } from "../_shared/cronAuth.ts";
import { toCheckStatus } from "../_shared/checkStatus.ts";
import { type Coleta, eventoDoMonitor, mudouDeEstado } from "./persistencia.ts";

/**
 * Etapa 213: grava a degradacao em `security_events` com o contrato real da
 * tabela (`event_type`, `severity`, `details`). Devolve o erro em vez de
 * descarta-lo: o monitor precisa saber que a auditoria nao foi gravada.
 */
export async function auditDegradation(
  client: { from: (t: string) => { insert: (r: unknown) => Promise<{ error: { message: string } | null }> } },
  input: { status: string; health: HealthResponse | null; latencyMs: number; requestId: string },
): Promise<{ error: { message: string } | null }> {
  const { error } = await client.from("security_events").insert(
    eventoDoMonitor({
      status: input.status,
      latencyMs: input.latencyMs,
      checks: input.health?.checks ?? {},
      requestId: input.requestId,
    }),
  );
  return { error: error ?? null };
}

interface HealthResponse {
  // O health-check responde healthy/degraded/unhealthy; chamadas antigas
  // usavam pass/warn/fail. A conversao fica em _shared/checkStatus.ts.
  status: string;
  checks?: Record<string, { status: string; observedValue?: unknown; output?: string }>;
}

async function forwardToSentry(dsn: string, payload: HealthResponse, requestId: string) {
  // Parse DSN: https://<key>@<host>/<project_id>
  const match = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!match) return;
  const [, key, host, projectId] = match;
  const url = `https://${host}/api/${projectId}/store/`;
  const auth = `Sentry sentry_version=7, sentry_key=${key}, sentry_client=lovable-health-monitor/1.0`;

  const failing = Object.entries(payload.checks ?? {})
    .filter(([, c]) => c.status !== "pass")
    .map(([k, c]) => `${k}=${c.status}`)
    .join(", ") || "unknown";

  const event = {
    event_id: crypto.randomUUID().replace(/-/g, ""),
    timestamp: new Date().toISOString(),
    level: payload.status === "fail" ? "error" : "warning",
    logger: "health-monitor",
    message: `Health degraded: ${failing}`,
    tags: { component: "edge-functions", request_id: requestId, health_status: payload.status },
    extra: { checks: payload.checks ?? {} },
  };

  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Sentry-Auth": auth },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // Swallow — Sentry outages must never fail the monitor.
  }
}

// `import.meta.main` evita abrir o listener quando o modulo e importado
// pelo teste (etapa 213). A guarda foi perdida num merge e o step de teste da
// cadeia de alerta voltou a morrer em NotCapable: Requires net access.
if (import.meta.main) Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "health-monitor", requestId });
  const corsHeaders = { ...getCorsHeaders(req), "Content-Type": "application/json" };

  // Cron auth — fail closed: sem CRON_SECRET configurado ninguém passa
  // (as irmãs usam o mesmo requireCronSecret; a versão inline era fail-open).
  const unauthorized = requireCronSecret(req, { failClosed: true, corsHeaders });
  if (unauthorized) {
    log.warn("unauthorized_cron_call");
    return unauthorized;
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  // Poll internal health-check
  let health: HealthResponse | null;
  const startedAt = Date.now();
  let latencyMs: number;
  try {
    // Bearer service-role passa o gateway (verify_jwt = true); o
    // x-cron-secret e o que identifica a chamada como interna e libera o corpo
    // completo do health-check (latencia, fila, saida de erro) — sem ele vem o
    // resumo publico e `checks` chegaria sem observedValue para gravar em
    // edge_health_history. Com CRON_SECRET ausente, a chamada acima
    // (requireCronSecret failClosed) ja barrou este monitor antes de chegar
    // aqui, entao o header nunca sai vazio por acidente.
    const res = await fetch(`${supabaseUrl}/functions/v1/health-check`, {
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        "x-cron-secret": Deno.env.get("CRON_SECRET") ?? "",
      },
      // O monitor mede latencia: sem teto, ele mesmo trava sem reportar.
      signal: AbortSignal.timeout(15_000),
    });
    health = (await res.json()) as HealthResponse;
    latencyMs = Date.now() - startedAt;
  } catch (e) {
    log.error("health_fetch_failed", { error: e instanceof Error ? e.message : String(e) });
    return new Response(JSON.stringify({ ok: false, error: "health fetch failed" }), { status: 502, headers: corsHeaders });
  }

  const status = toCheckStatus(health?.status);
  log.info("health_polled", { status, latencyMs });

  // A coleta anterior, lida antes de gravar esta: so se registra o que mudou.
  const { data: anterior, error: erroAnterior } = await supabase
    .from("edge_health_history")
    .select("status, checks")
    .eq("source", "health-monitor")
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (erroAnterior) {
    log.warn("edge_health_previous_failed", { error: erroAnterior.message });
  }
  const mudou = mudouDeEstado(anterior as Coleta | null, { status, checks: health?.checks ?? {} });

  // Persistir a coleta para alimentar o resumo consolidado de /status.
  // Falha na persistência nunca deve derrubar o monitor.
  const { error: persistError } = await supabase.from("edge_health_history").insert({
    status,
    checks: health?.checks ?? {},
    latency_ms: latencyMs,
    source: "health-monitor",
  });
  if (persistError) {
    log.warn("edge_health_persist_failed", { error: persistError.message });
  }

  if (status !== "pass" && mudou) {
    // Audit in security_events
    // security_events nao possui description/metadata: as colunas reais sao
    // severity (NOT NULL) e details. O insert anterior passava colunas
    // inexistentes e a degradacao nunca era auditada. O payload fica em
    // persistencia.ts para o teste travar o formato (etapa 213).
    const { error: auditError } = await auditDegradation(
      supabase as unknown as Parameters<typeof auditDegradation>[0],
      { status, health, latencyMs, requestId },
    );
    if (auditError) {
      log.warn("health_audit_failed", { error: auditError.message });
    }

    // Forward to Sentry if DSN configured
    const dsn = Deno.env.get("SENTRY_DSN");
    if (dsn) {
      await forwardToSentry(dsn, { ...(health as HealthResponse), status }, requestId);
    }
  }

  return new Response(JSON.stringify({ ok: true, status, requestId }), { status: 200, headers: corsHeaders });
});
