// Nome `index.test.ts` porque o CI roda `supabase/functions/*/index.test.ts`
// (ci.yml, passo "Run Edge Function contract tests"); o alvo é o montador da
// linha de `backup_logs`, em módulo separado porque importar `index.ts` sobe o
// `serve()`. `node:assert` em vez do std remoto: não acrescenta dependência ao
// deno.lock.
import { deepStrictEqual as assertEquals } from "node:assert";
import { montarLinhaDeLog } from "./linhaDeLog.ts";

const BASE = {
  backupId: "backup-1766000000000",
  criadoEm: "2026-12-17T06:30:00.000Z",
};

Deno.test("montarLinhaDeLog: tabela que falhou no upload vai para truncated_tables", () => {
  const linha = montarLinhaDeLog({
    ...BASE,
    results: { profiles: 12 },
    truncatedTables: [],
    failedTables: ["jobs"],
  });

  assertEquals(linha.truncated_tables, ["jobs"]);
  // A tabela que não subiu continua fora de row_counts: é assim que se separa
  // "subiu incompleta" de "não subiu".
  assertEquals(linha.row_counts, { profiles: 12 });
});

Deno.test("montarLinhaDeLog: execução em que nada subiu não grava null em truncated_tables", () => {
  const linha = montarLinhaDeLog({
    ...BASE,
    results: {},
    truncatedTables: [],
    failedTables: ["jobs", "profiles", "machines"],
  });

  assertEquals(linha.truncated_tables, ["jobs", "profiles", "machines"]);
});

Deno.test("montarLinhaDeLog: truncadas e falhas na mesma lista, sem repetir a tabela que truncou e falhou", () => {
  const linha = montarLinhaDeLog({
    ...BASE,
    results: { profiles: 12 },
    truncatedTables: ["jobs", "machines"],
    failedTables: ["jobs"],
  });

  assertEquals(linha.truncated_tables, ["jobs", "machines"]);
});

Deno.test("montarLinhaDeLog: execução completa grava null (nenhuma tabela de fora)", () => {
  const linha = montarLinhaDeLog({
    ...BASE,
    results: { jobs: 10, profiles: 12 },
    truncatedTables: [],
    failedTables: [],
  });

  assertEquals(linha.truncated_tables, null);
  assertEquals(linha.storage_path, "backups/backup-1766000000000/");
  assertEquals(linha.created_at, "2026-12-17T06:30:00.000Z");
});
