// Nome `index.test.ts` porque o CI roda `supabase/functions/*/index.test.ts`
// (ci.yml, passo "Run Edge Function contract tests"). Importar `index.ts`
// subiria o `serve()`, entao o alvo e o modulo de acesso.
// `node:assert` em vez do std remoto: nao acrescenta dependencia ao deno.lock.
import { deepStrictEqual as assertEquals } from "node:assert";
import { decidirAcessoPorVinculo, TELEMETRIA_MAX_POR_JANELA, TELEMETRIA_JANELA_SEGUNDOS } from "./acesso.ts";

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