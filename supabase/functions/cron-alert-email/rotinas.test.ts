import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { FAILURE_THRESHOLD, isProblem, latestPerJob, type HealthRow } from "./rotinas.ts";

function linha(over: Partial<HealthRow> = {}): HealthRow {
  return {
    jobid: 1,
    jobname: "job diario",
    schedule: "0 3 * * *",
    last_status: "succeeded",
    last_run: "2026-12-08T03:00:00Z",
    last_error: null,
    consecutive_failures: 0,
    is_stale: false,
    expected_interval_minutes: 1440,
    captured_at: "2026-12-08T04:00:00Z",
    ...over,
  };
}

Deno.test("latestPerJob mantem so a coleta mais recente de cada rotina", () => {
  const resultado = latestPerJob([
    linha({ jobid: 7, captured_at: "2026-12-08T04:00:00Z", consecutive_failures: 1 }),
    linha({ jobid: 7, captured_at: "2026-12-08T05:00:00Z", consecutive_failures: 4 }),
    linha({ jobid: 9, captured_at: "2026-12-08T05:00:00Z" }),
  ]);

  assertEquals(resultado.length, 2);
  const rotina7 = resultado.find((r) => r.jobid === 7);
  assertEquals(rotina7?.consecutive_failures, 4);
});

Deno.test("isProblem acusa falha a partir do limite consecutivo", () => {
  assertEquals(isProblem(linha({ consecutive_failures: FAILURE_THRESHOLD - 1 })), null);
  assertEquals(isProblem(linha({ consecutive_failures: FAILURE_THRESHOLD })), "failure");
});

Deno.test("isProblem acusa rotina silenciosa quando is_stale", () => {
  assertEquals(isProblem(linha({ is_stale: true })), "stale");
});

Deno.test("isProblem nao acusa rotina saudavel", () => {
  assertEquals(isProblem(linha()), null);
});