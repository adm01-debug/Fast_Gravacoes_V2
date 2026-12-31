/**
 * Etapa 213: payload da auditoria de degradacao em `security_events`.
 *
 * `security_events` nao possui `description` nem `metadata`; as colunas reais
 * sao `event_type`, `severity` (NOT NULL) e `details`. O insert anterior
 * passava colunas inexistentes e a degradacao nunca era auditada. A
 * severidade usa o vocabulario que `SecurityEventsLog` renderiza — `high` e
 * `medium` apareceriam como "info" e sem aviso.
 */
export const EVENTO_DEGRADACAO = "HEALTH_DEGRADED";

export function statusSeveridade(status: string): "error" | "warning" | "info" {
  if (status === "fail") return "error";
  if (status === "warn" || status === "degraded") return "warning";
  return "info";
}

export interface EventoDegradacao {
  event_type: string;
  severity: "error" | "warning" | "info";
  details: {
    source: string;
    status: string;
    latency_ms: number;
    checks: Record<string, unknown>;
    request_id: string;
  };
}

export function eventoDoMonitor(input: {
  status: string;
  latencyMs: number;
  checks: Record<string, unknown>;
  requestId: string;
}): EventoDegradacao {
  return {
    event_type: EVENTO_DEGRADACAO,
    severity: statusSeveridade(input.status),
    details: {
      source: "health-monitor",
      status: input.status,
      latency_ms: input.latencyMs,
      checks: input.checks,
      request_id: input.requestId,
    },
  };
}

/** Uma coleta, como fica em `edge_health_history`. */
export interface Coleta {
  status: string;
  checks: Record<string, { status?: string }> | null;
}

/**
 * Mudou o que esta errado? O monitor roda a cada 5 minutos: auditar toda coleta ruim gravava 288
 * eventos iguais por dia. So vale registrar quando o veredito ou a lista de problemas muda. Sem a
 * coleta anterior (primeira vez, ou leitura que falhou), registra: calar seria pior.
 */
export function mudouDeEstado(anterior: Coleta | null, atual: Coleta): boolean {
  if (!anterior) return true;
  const problemas = (c: Coleta) =>
    [c.status, ...Object.entries(c.checks ?? {}).filter(([, v]) => v?.status !== "pass").map(([k, v]) => `${k}=${v?.status}`).sort()].join("|");
  return problemas(anterior) !== problemas(atual);
}
