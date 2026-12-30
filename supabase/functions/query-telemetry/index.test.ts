// Nome `index.test.ts` porque o CI roda `supabase/functions/*/index.test.ts`
// (ci.yml, passo "Run Edge Function contract tests"). Importar `index.ts`
// subiria o `serve()`, entao o alvo e o modulo de acesso.
// `node:assert` em vez do std remoto: nao acrescenta dependencia ao deno.lock.
import { deepStrictEqual as assertEquals } from "node:assert";
import { decidirAcessoPorVinculo, decidirCorpo, TELEMETRIA_MAX_POR_JANELA, TELEMETRIA_JANELA_SEGUNDOS } from "./acesso.ts";
import { validarCorpoDeTelemetria } from "../_shared/queryTelemetryRules.ts";

Deno.test("decidirAcessoPorVinculo: usuario com vinculo ativo escreve", () => {
  assertEquals(decidirAcessoPorVinculo({ id: "ur-1" }, null), { permitido: true });
});

Deno.test("decidirAcessoPorVinculo: usuario sem nenhum vinculo ativo recebe 403", () => {
  const decisao = decidirAcessoPorVinculo(null, null);
  assertEquals(decisao, {
    permitido: false,
    status: 403,
    erro: "Sem papel ativo",
    motivo: "sem_papel_ativo",
  });
});

Deno.test("decidirAcessoPorVinculo: falha de leitura nega com 503 em vez de liberar", () => {
  const decisao = decidirAcessoPorVinculo(null, { message: "timeout" });
  assertEquals(decisao.permitido, false);
  assertEquals(decisao.permitido === false ? decisao.status : null, 503);
  assertEquals(decisao.permitido === false ? decisao.motivo : null, "falha_ao_validar");
});

Deno.test("limite de volume da telemetria e 60 linhas por minuto por usuario", () => {
  assertEquals(TELEMETRIA_MAX_POR_JANELA, 60);
  assertEquals(TELEMETRIA_JANELA_SEGUNDOS, 60);
});

Deno.test("decidirCorpo: corpo valido vira a linha a inserir com o user_id do JWT", () => {
  const decisao = decidirCorpo(
    { operation: "get", table_name: "jobs", duration_ms: 4000 },
    "u1",
    validarCorpoDeTelemetria,
  );
  assertEquals(decisao.status, 202);
  const registro = decisao.status === 202 ? decisao.registro : null;
  assertEquals(registro, {
    operation: "GET",
    table_name: "jobs",
    rpc_name: null,
    duration_ms: 4000,
    severity: "slow",
    error_message: null,
    user_id: "u1",
  });
});

Deno.test("decidirCorpo: o user_id do cliente e descartado em favor do JWT", () => {
  const decisao = decidirCorpo(
    { operation: "POST", table_name: "jobs", duration_ms: 10, user_id: "intruso" },
    null,
    validarCorpoDeTelemetria,
  );
  const registro = decisao.status === 202 ? decisao.registro : null;
  assertEquals(registro?.user_id, null);
});

Deno.test("decidirCorpo: corpo invalido responde 400 com o motivo da validacao", () => {
  assertEquals(decidirCorpo(null, "u1", validarCorpoDeTelemetria), {
    status: 400,
    erro: "corpo invalido",
  });
  assertEquals(
    decidirCorpo({ operation: "GET", table_name: "jobs", duration_ms: -1 }, "u1", validarCorpoDeTelemetria),
    { status: 400, erro: "duration_ms invalida" },
  );
});

Deno.test("decidirCorpo: a severidade vem do servidor, nunca do cliente", () => {
  const decisao = decidirCorpo(
    { operation: "GET", table_name: "jobs", duration_ms: 5, severity: "normal" },
    "u1",
    validarCorpoDeTelemetria,
  );
  const registro = decisao.status === 202 ? decisao.registro : null;
  assertEquals(registro?.severity, "normal");
  const lenta = decidirCorpo(
    { operation: "GET", table_name: "jobs", duration_ms: 9000, severity: "normal" },
    "u1",
    validarCorpoDeTelemetria,
  );
  assertEquals(lenta.status === 202 ? lenta.registro.severity : null, "very_slow");
});
