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