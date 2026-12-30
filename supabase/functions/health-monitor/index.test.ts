/**
 * Trava da auditoria de saúde (etapa 213).
 *
 * O defeito original (EDG-08) gravava a degradação em colunas que não existem
 * em `security_events` (`description`/`metadata`) e descartava o erro: o
 * monitor respondia "ok" sem nenhum registro de auditoria. O teste trava o
 * contrato real da tabela e o reporte de falha.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { auditDegradation } from "./index.ts";

type Linha = Record<string, unknown>;

interface Captura {
  tabela: string;
  rows: Linha[];
  erro: { message: string } | null;
}

function fakeClient(captura: Captura) {
  const api = {
    insert: (rows: Linha | Linha[]) => {
      captura.rows.push(...(Array.isArray(rows) ? rows : [rows]));
      return Promise.resolve({ data: null, error: captura.erro });
    },
  };
  return {
    from: (tabela: string) => {
      captura.tabela = tabela;
      return api;
    },
  };
}

function capturaVazia(erro: { message: string } | null = null): Captura {
  return { tabela: "", rows: [], erro };
}

Deno.test("health-monitor: degradacao grava no contrato real de security_events", async () => {
  const captura = capturaVazia();
  const resultado = await auditDegradation(fakeClient(captura) as never, {
    status: "fail",
    health: { status: "fail", checks: { db: { status: "fail", output: "timeout" } } },
    latencyMs: 812,
    requestId: "req-1",
  });

  assertEquals(resultado.error, null);
  assertEquals(captura.tabela, "security_events");
  assertEquals(captura.rows.length, 1);

  const linha = captura.rows[0];
  assertEquals(linha.event_type, "HEALTH_DEGRADED");
  assertEquals(linha.severity, "error");
  // Colunas do defeito original: não existem na tabela.
  assertEquals("description" in linha, false);
  assertEquals("metadata" in linha, false);

  const detalhes = linha.details as Linha;
  assertEquals(detalhes.source, "health-monitor");
  assertEquals(detalhes.status, "fail");
  assertEquals(detalhes.latency_ms, 812);
  assertEquals(detalhes.request_id, "req-1");
  assertEquals((detalhes.checks as Record<string, unknown>).db, {
    status: "fail",
    output: "timeout",
  });
});

Deno.test("health-monitor: severidade de aviso nao vira erro", async () => {
  const captura = capturaVazia();
  await auditDegradation(fakeClient(captura) as never, {
    status: "warn",
    health: null,
    latencyMs: 10,
    requestId: "req-2",
  });
  assertEquals(captura.rows[0].severity, "warning");
  // Sem coleta, `checks` sai vazio em vez de `undefined`.
  assertEquals((captura.rows[0].details as Linha).checks, {});
});

Deno.test("health-monitor: falha na gravacao e reportada", async () => {
  const captura = capturaVazia({ message: "column metadata does not exist" });
  const resultado = await auditDegradation(fakeClient(captura) as never, {
    status: "fail",
    health: null,
    latencyMs: 5,
    requestId: "req-3",
  });
  assertEquals(resultado.error?.message, "column metadata does not exist");
});