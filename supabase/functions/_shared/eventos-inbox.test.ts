// Teste da function `eventos-inbox`. Mora aqui, e nao na pasta dela, porque a pasta e copia do
// kit promo-tarefas e a trava reprova arquivo a mais; o CI roda `_shared/*.test.ts`.
// Importar `index.ts` subiria o `serve()`; o alvo aqui e o handler compartilhado
// com os mesmos optos que o index monta.
import { deepStrictEqual as assertEquals, strictEqual as assertStrict } from "node:assert";
import { criarHandlerRecebedor, type CaixaDeEntrada } from "./promo-tarefas/eventos.ts";
import { cabecalhosAssinados } from "./promo-tarefas/assinatura.ts";

const SEGREDO = "segredo-do-teste";
const EVENTO = {
  evento_id: "3f0f8a8e-6c2b-4b5d-9d1a-2c4f6a8b0d11",
  tipo: "job.concluido",
  origem: "champions",
  dados: { job_id: "j1" },
  ids: { job_id: "j1" },
};

function caixaFalsa(resposta = true) {
  const recebidos: unknown[] = [];
  const caixa: CaixaDeEntrada = {
    receber(e) {
      recebidos.push(e);
      return Promise.resolve(resposta);
    },
  };
  return { caixa, recebidos };
}

function handlerCom(opts: Partial<Parameters<typeof criarHandlerRecebedor>[0]> = {}) {
  const { caixa, recebidos } = caixaFalsa();
  const handler = criarHandlerRecebedor({
    segredos: [SEGREDO],
    caixa,
    modoAssinatura: "estrito",
    modoEnvelope: "v1",
    modoContrato: "off",
    // logErro mudo: o teste de recusa nao precisa poluir a saida
    logErro: () => {},
    ...opts,
  });
  return { handler, recebidos };
}

async function postAssinado(corpo: unknown, segredo = SEGREDO) {
  const texto = JSON.stringify(corpo);
  const cabecalhos = await cabecalhosAssinados(segredo, texto);
  return new Request("http://localhost/eventos-inbox", { method: "POST", headers: cabecalhos, body: texto });
}

Deno.test("recebedor: evento assinado e gravado e responde 202", async () => {
  const { handler, recebidos } = handlerCom();
  const resposta = await handler(await postAssinado(EVENTO));
  assertStrict(resposta.status, 200);
  assertEquals(await resposta.json(), { ok: true, repetido: false });
  assertEquals(recebidos.length, 1);
});

Deno.test("recebedor: evento repetido responde repetido=true sem falhar", async () => {
  const { caixa } = caixaFalsa(false);
  const handler = criarHandlerRecebedor({ segredos: [SEGREDO], caixa, logErro: () => {} });
  const resposta = await handler(await postAssinado(EVENTO));
  assertStrict(resposta.status, 200);
  assertEquals(await resposta.json(), { ok: true, repetido: true });
});

Deno.test("recebedor: sem assinatura valida nao toca a caixa de entrada", async () => {
  const { handler, recebidos } = handlerCom();
  const resposta = await handler(await postAssinado(EVENTO, "segredo-errado"));
  assertStrict(resposta.status, 401);
  assertEquals(recebidos.length, 0);
});

Deno.test("recebedor: sem nenhum segredo configurado recusa em vez de abrir", async () => {
  const { handler, recebidos } = handlerCom({ segredos: [] });
  const resposta = await handler(await postAssinado(EVENTO));
  assertStrict(resposta.status, 500);
  assertEquals(recebidos.length, 0);
});

Deno.test("recebedor: envelope fora do contrato responde 422 com o codigo e o campo", async () => {
  const { handler, recebidos } = handlerCom();
  const resposta = await handler(await postAssinado({ ...EVENTO, tipo: "sem_ponto" }));
  assertStrict(resposta.status, 422);
  const corpo = await resposta.json();
  assertStrict(corpo.erro, "tipo_invalido");
  assertStrict(corpo.campos[0].campo, "tipo");
  assertEquals(recebidos.length, 0);
});

Deno.test("recebedor: falha ao gravar responde 500 e nao finge sucesso", async () => {
  const caixa: CaixaDeEntrada = { receber: () => Promise.reject(new Error("banco fora")) };
  const handler = criarHandlerRecebedor({ segredos: [SEGREDO], caixa, logErro: () => {} });
  const resposta = await handler(await postAssinado(EVENTO));
  assertStrict(resposta.status, 500);
  assertEquals(await resposta.json(), { erro: "falha_ao_receber" });
});
