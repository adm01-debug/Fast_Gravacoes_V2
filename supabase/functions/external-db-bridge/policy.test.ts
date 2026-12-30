// Etapa 254: o tunel de banco roda com service-role, sem RLS. A lista de
// tabelas permitidas e a unica barreira entre um manager e a tabela que
// define quem e admin. Este teste reprova se qualquer uma das tres voltar.
import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ALLOWED_TABLES, isWriteAllowedForRoles, validateBridgeRequest } from "./policy.ts";

const FORA_DA_LISTA = ["user_roles", "audit_log", "security_events"];

Deno.test("tabelas que definem quem e admin e a trilha de auditoria ficam fora", () => {
  for (const tabela of FORA_DA_LISTA) {
    assert(!ALLOWED_TABLES.has(tabela), `${tabela} nao pode voltar a allowlist do bridge`);
    for (const action of ["select", "insert", "update", "delete", "upsert"]) {
      const r = validateBridgeRequest({ action, table: tabela });
      assertEquals(r.valid, false, `${action} em ${tabela} deve ser recusado`);
      assertEquals(r.error, "Tabela não permitida");
    }
  }
});

Deno.test("escrita pelo bridge nao e liberada a papel diferente de administrador", () => {
  for (const action of ["insert", "update", "upsert", "delete"]) {
    assertEquals(isWriteAllowedForRoles(action, []), false);
    assertEquals(isWriteAllowedForRoles(action, ["operator"]), false);
    assertEquals(isWriteAllowedForRoles(action, ["manager"]), false);
    assertEquals(isWriteAllowedForRoles(action, ["manager", "operator"]), false);
    assertEquals(isWriteAllowedForRoles(action, ["admin"]), true);
  }
});

Deno.test("leitura continua liberada ao manager", () => {
  assertEquals(isWriteAllowedForRoles("select", ["manager"]), true);
});
// A.13.77: o bridge roda com service-role; limit/offset/data sem teto derrubam
// a function. Estes testes travam a normalizacao.
Deno.test("limit e offset sao normalizados para a faixa segura", async () => {
  const { BRIDGE_MAX_LIMIT, BRIDGE_DEFAULT_LIMIT } = await import("./policy.ts");
  const enorme = validateBridgeRequest({ action: "select", table: "jobs", params: { limit: 10_000_000 } });
  assertEquals(enorme.valid, true);
  assertEquals(enorme.data?.params?.limit, BRIDGE_MAX_LIMIT);

  const negativo = validateBridgeRequest({ action: "select", table: "jobs", params: { limit: -5, offset: -10 } });
  assertEquals(negativo.data?.params?.limit, 1);
  assertEquals(negativo.data?.params?.offset, 0);

  const texto = validateBridgeRequest({ action: "select", table: "jobs", params: { limit: "250", offset: "10" } });
  assertEquals(texto.data?.params?.limit, 250);
  assertEquals(texto.data?.params?.offset, 10);

  const soOffset = validateBridgeRequest({ action: "select", table: "jobs", params: { offset: 5 } });
  assertEquals(soOffset.data?.params?.limit, BRIDGE_DEFAULT_LIMIT);

  const lixo = validateBridgeRequest({ action: "select", table: "jobs", params: { limit: "abc" } });
  assertEquals(lixo.data?.params?.limit, BRIDGE_DEFAULT_LIMIT);
});

Deno.test("params de RPC nao passam pela normalizacao de tabela", () => {
  const r = validateBridgeRequest({ action: "rpc", rpc: "has_role", params: { limit: 9_999_999 } });
  assertEquals(r.valid, true);
  assertEquals(r.data?.params?.limit, 9_999_999);
});

Deno.test("insert com mais linhas que o teto e recusado", async () => {
  const { BRIDGE_MAX_ROWS } = await import("./policy.ts");
  const grande = { action: "insert", table: "jobs", params: { data: Array.from({ length: BRIDGE_MAX_ROWS + 1 }, (_, i) => ({ id: i })) } };
  const r = validateBridgeRequest(grande);
  assertEquals(r.valid, false);
  assert(r.error?.includes(String(BRIDGE_MAX_ROWS)) ?? false);
});

// A.13.76: match/data iam crus para .match()/.insert(); chave com pontuacao e
// operador do PostgREST, nao coluna.
Deno.test("match so aceita nome simples de coluna", async () => {
  const { BRIDGE_MAX_MATCH_KEYS } = await import("./policy.ts");
  const ok = validateBridgeRequest({ action: "update", table: "jobs", params: { data: { status: "done" }, match: { id: "abc", machine_id: "m1" } } });
  assertEquals(ok.valid, true);

  for (const chave of ["id.gt", "id->>x", "id,status", "Id", "*"]) {
    const r = validateBridgeRequest({ action: "update", table: "jobs", params: { data: { status: "done" }, match: { [chave]: "x" } } });
    assertEquals(r.valid, false);
  }

  const amplo = validateBridgeRequest({
    action: "delete",
    table: "jobs",
    params: { match: Object.fromEntries(Array.from({ length: BRIDGE_MAX_MATCH_KEYS + 1 }, (_, i) => [`c${i}`, i])) },
  });
  assertEquals(amplo.valid, false);

  const lista = validateBridgeRequest({ action: "delete", table: "jobs", params: { match: ["id"] } });
  assertEquals(lista.valid, false);
});

Deno.test("data so aceita nome simples de coluna, inclusive em lote", () => {
  const loteOk = validateBridgeRequest({ action: "insert", table: "jobs", params: { data: [{ name: "a" }, { name: "b" }] } });
  assertEquals(loteOk.valid, true);

  const chaveRuim = validateBridgeRequest({ action: "insert", table: "jobs", params: { data: { "name,id": "a" } } });
  assertEquals(chaveRuim.valid, false);

  const loteRuim = validateBridgeRequest({ action: "upsert", table: "jobs", params: { data: [{ ok: 1 }, { "x.y": 2 }] } });
  assertEquals(loteRuim.valid, false);

  const naoObjeto = validateBridgeRequest({ action: "insert", table: "jobs", params: { data: ["a"] } });
  assertEquals(naoObjeto.valid, false);
});
