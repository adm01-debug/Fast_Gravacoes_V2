import assert from "node:assert";
import { requestJson, rodarCaso, runContractSuite } from "./test-utils.ts";

const ok = () => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));

Deno.test("requestJson monta POST JSON com os headers extras", async () => {
  const req = requestJson("POST", { a: 1 }, { Authorization: "Bearer t" });
  assert.equal(req.method, "POST");
  assert.equal(req.headers.get("content-type"), "application/json");
  assert.equal(req.headers.get("authorization"), "Bearer t");
  assert.deepEqual(await req.json(), { a: 1 });
});

Deno.test("rodarCaso aceita quando o status esta no contrato", async () => {
  await rodarCaso(ok, { nome: "ok", montar: () => requestJson("GET", undefined), esperado: [200, 201] });
});

Deno.test("rodarCaso reprova status fora do contrato", async () => {
  await assert.rejects(
    () => rodarCaso(ok, { nome: "status errado", montar: () => requestJson("GET", undefined), esperado: 204 }),
    /status 200, esperado 204/,
  );
});

Deno.test("rodarCaso reprova handler que lanca em vez de responder", async () => {
  await assert.rejects(
    () =>
      rodarCaso(() => Promise.reject(new Error("boom")), {
        nome: "excecao",
        montar: () => requestJson("GET", undefined),
        esperado: 200,
      }),
    /o handler lancou boom/,
  );
});

Deno.test("rodarCaso entrega o corpo JSON parseado para verificar", async () => {
  let recebido: unknown = null;
  await rodarCaso(ok, {
    nome: "verifica",
    montar: () => requestJson("GET", undefined),
    esperado: 200,
    verificar: (_resp, corpo) => {
      recebido = corpo;
    },
  });
  assert.deepEqual(recebido, { ok: true });
});

Deno.test("rodarCaso exige CORS quando o caso pede", async () => {
  await assert.rejects(
    () =>
      rodarCaso(ok, {
        nome: "sem cors",
        montar: () => requestJson("OPTIONS", undefined),
        esperado: 200,
        exigirCors: true,
      }),
    /sem Access-Control-Allow-Origin/,
  );
  await rodarCaso(
    () =>
      Promise.resolve(
        new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } }),
      ),
    {
      nome: "com cors",
      montar: () => requestJson("OPTIONS", undefined),
      esperado: 204,
      exigirCors: true,
    },
  );
});

Deno.test("runContractSuite e exportado", () => {
  assert.equal(typeof runContractSuite, "function");
});
