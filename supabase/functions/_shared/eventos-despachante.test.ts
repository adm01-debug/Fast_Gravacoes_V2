// Teste da function `eventos-despachante`. Mora aqui, e nao na pasta dela, porque a pasta e copia do
// kit promo-tarefas e a trava reprova arquivo a mais; o CI roda `_shared/*.test.ts`.
// Importar `index.ts` subiria o `serve()`; o alvo aqui e o handler compartilhado
// com os mesmos optos que o index monta.
import { deepStrictEqual as assertEquals, strictEqual as assertStrict } from "node:assert";
import { criarHandlerDespachante, type FilaDeSaida } from "./promo-tarefas/eventos.ts";

const SEGREDO_CRON = "cron-do-teste";

function filaVazia(): FilaDeSaida {
  return {
    reservarLote: () => Promise.resolve([]),
    finalizar: () => Promise.resolve(null),
  };
}

function handlerCom(opts: Partial<Parameters<typeof criarHandlerDespachante>[0]> = {}) {
  return criarHandlerDespachante({
    segredoCron: SEGREDO_CRON,
    fila: filaVazia(),
    segredoDe: () => undefined,
    logErro: () => {},
    ...opts,
  });
}

function req(cabecalhos: Record<string, string> = {}, metodo = "POST") {
  return new Request("http://localhost/eventos-despachante", { method: metodo, headers: cabecalhos });
}

Deno.test("despachante: x-cron-secret certo dispara o lote", async () => {
  const resposta = await handlerCom()(req({ "x-cron-secret": SEGREDO_CRON }));
  assertStrict(resposta.status, 200);
  const corpo = await resposta.json();
  assertStrict(corpo.ok, true);
});

Deno.test("despachante: segredo errado responde 401 sem tocar a fila", async () => {
  let reservou = false;
  const fila: FilaDeSaida = {
    reservarLote: () => {
      reservou = true;
      return Promise.resolve([]);
    },
    finalizar: () => Promise.resolve(null),
  };
  const resposta = await handlerCom({ fila })(req({ "x-cron-secret": "errado" }));
  assertStrict(resposta.status, 401);
  assertStrict(reservou, false);
});

Deno.test("despachante: sem segredo nenhum configurado responde 500 em vez de abrir", async () => {
  const handler = handlerCom({ segredoCron: undefined });
  const resposta = await handler(req());
  assertStrict(resposta.status, 500);
  assertEquals(await resposta.json(), { erro: "sem_segredo" });
});

Deno.test("despachante: metodo diferente de POST responde 405", async () => {
  const resposta = await handlerCom()(req({ "x-cron-secret": SEGREDO_CRON }, "GET"));
  assertStrict(resposta.status, 405);
});

Deno.test("despachante: segredo so no Vault vale pelo validarCron do banco", async () => {
  let consultou = "";
  const handler = handlerCom({
    segredoCron: undefined,
    validarCron: (token) => {
      consultou = token;
      return Promise.resolve(token === "do-vault");
    },
  });
  const resposta = await handler(req({ "x-cron-secret": "do-vault" }));
  assertStrict(resposta.status, 200);
  assertEquals(consultou, "do-vault");
});

Deno.test("despachante: falha do banco ao validar o segredo nega em vez de liberar", async () => {
  const handler = handlerCom({
    segredoCron: undefined,
    validarCron: () => Promise.reject(new Error("timeout")),
  });
  const resposta = await handler(req({ "x-cron-secret": "do-vault" }));
  assertStrict(resposta.status, 401);
});

Deno.test("despachante: fila que estoura responde 500 sem vazar o erro interno", async () => {
  const fila: FilaDeSaida = {
    reservarLote: () => Promise.reject(new Error("conexao caiu")),
    finalizar: () => Promise.resolve(null),
  };
  const resposta = await handlerCom({ fila })(req({ "x-cron-secret": SEGREDO_CRON }));
  assertStrict(resposta.status, 500);
  assertEquals(await resposta.json(), { erro: "falha_interna" });
});
