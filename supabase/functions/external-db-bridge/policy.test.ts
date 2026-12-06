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