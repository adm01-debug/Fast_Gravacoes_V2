// Etapa 213 (EDG-08): a segunda metade da cadeia de alerta das rotinas
// automaticas. O `cron-alert-email` avisa quando a rotina falha; quem avisa
// quando o proprio monitor de saude falha e' este insert em
// `security_events` — ele ja gravou colunas inexistentes e a degradacao
// nunca foi auditada. O teste trava o payload no formato real da tabela
// (`event_type`, `severity`, `details`).
import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { eventoDoMonitor, statusSeveridade } from "./persistencia.ts";

Deno.test("degradacao vira evento auditavel com as colunas reais da tabela", () => {
  const evento = eventoDoMonitor({
    status: "fail",
    latencyMs: 812,
    checks: { database: { status: "fail" }, storage: { status: "pass" } },
    requestId: "req-1",
  });

  assertEquals(Object.keys(evento).sort(), ["details", "event_type", "severity"]);
  assertEquals(evento.event_type, "HEALTH_DEGRADED");
  assertEquals(evento.severity, "error");
  assertEquals(evento.details.request_id, "req-1");
  const banco = evento.details.checks.database as { status: string };
  assertEquals(banco.status, "fail");
  // Descricao solta nao existe na tabela: o conteudo vai dentro de `details`.
  assert(!("description" in evento));
  assert(!("metadata" in evento));
});

Deno.test("severidade usa o vocabulario que a tela de seguranca renderiza", () => {
  assertEquals(statusSeveridade("fail"), "error");
  assertEquals(statusSeveridade("warn"), "warning");
  assertEquals(statusSeveridade("degraded"), "warning");
});