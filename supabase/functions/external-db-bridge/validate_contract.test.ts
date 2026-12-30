// A.21.58: o validador de contrato da bridge nao tinha nenhum importador e
// chamava testBridge() no topo do modulo. Agora e funcao exportada, que so roda
// em `deno run` (import.meta.main). Este teste prova que importar e inofensivo.
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { testBridge } from "./validate_contract.ts";

Deno.test("validate_contract: importar o modulo nao dispara request", () => {
  assertEquals(typeof testBridge, "function");
  assert(
    testBridge.constructor.name === "AsyncFunction",
    "testBridge precisa ser async para ser aguardada pelo runner",
  );
});

const ENV = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "BRIDGE_USER_ACCESS_TOKEN", "SUPABASE_SERVICE_ROLE_KEY"];

/** Roda o validador com env e fetch falsos; devolve os headers de cada chamada. */
async function rodar(env: Record<string, string>) {
  const anterior = ENV.map((k) => [k, Deno.env.get(k)] as const);
  const fetchReal = globalThis.fetch;
  const chamadas: Headers[] = [];
  globalThis.fetch = (_url, init) => {
    chamadas.push(new Headers(init?.headers));
    return Promise.resolve(Response.json({ error: "Tabela não permitida" }, { status: 400 }));
  };
  try {
    for (const k of ENV) Deno.env.delete(k);
    for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
    return { passaram: await testBridge(), chamadas };
  } finally {
    globalThis.fetch = fetchReal;
    for (const [k, v] of anterior) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

Deno.test("validate_contract: autentica como usuario, nunca com service role", async () => {
  const { chamadas, passaram } = await rodar({
    SUPABASE_URL: "http://supabase.test",
    SUPABASE_ANON_KEY: "anon",
    BRIDGE_USER_ACCESS_TOKEN: "jwt-do-usuario",
    SUPABASE_SERVICE_ROLE_KEY: "service-role",
  });
  assertEquals(chamadas.length, 4);
  for (const h of chamadas) {
    assertEquals(h.get("authorization"), "Bearer jwt-do-usuario");
    assertEquals(h.get("apikey"), "anon");
  }
  // So os dois contratos de tabela bloqueada batem com a resposta falsa.
  assertEquals(passaram, 2);
});

Deno.test("validate_contract: sem token de usuario nao chama a bridge", async () => {
  const { chamadas, passaram } = await rodar({
    SUPABASE_URL: "http://supabase.test",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service-role",
  });
  assertEquals(chamadas.length, 0);
  assertEquals(passaram, 0);
});
