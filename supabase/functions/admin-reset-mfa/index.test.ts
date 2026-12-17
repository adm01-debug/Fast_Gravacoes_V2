/**
 * A.15.27 / A.15.29 - as quatro portas de recusa do break-glass.
 * Se qualquer uma abrir por acidente, o MFA vira decorativo: um usuario
 * sem segundo fator poderia se passar por admin ou se auto-limpar.
 */
import { assertEquals } from "jsr:@std/assert@1";
import { decidirReset } from "./index.ts";

const base = { idDoChamador: "u-admin", idDoAlvo: "u-travado", aalDoChamador: "aal2" as const };

Deno.test("admin em aal2 reseta o MFA de outro usuario", () => {
  const r = decidirReset({ ...base, papeisDoChamador: ["admin"] });
  assertEquals(r.ok, true);
});

Deno.test("coordinator e manager tambem resetam", () => {
  for (const papel of ["coordinator", "manager"]) {
    assertEquals(decidirReset({ ...base, papeisDoChamador: [papel] }).ok, true);
  }
});

Deno.test("operator nao reseta (403 PAPEL_INSUFICIENTE)", () => {
  const r = decidirReset({ ...base, papeisDoChamador: ["operator"] });
  assertEquals(r.ok, false);
  if (!r.ok) {
    assertEquals(r.status, 403);
    assertEquals(r.codigo, "PAPEL_INSUFICIENTE");
  }
});

Deno.test("sem papel nenhum nao reseta", () => {
  const r = decidirReset({ ...base, papeisDoChamador: [] });
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.codigo, "PAPEL_INSUFICIENTE");
});

Deno.test("admin em aal1 nao reseta (403 AAL2_NECESSARIO)", () => {
  const r = decidirReset({ ...base, papeisDoChamador: ["admin"], aalDoChamador: "aal1" });
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.codigo, "AAL2_NECESSARIO");
});

Deno.test("aal ausente no token conta como aal1", () => {
  const r = decidirReset({ ...base, papeisDoChamador: ["admin"], aalDoChamador: undefined });
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.codigo, "AAL2_NECESSARIO");
});

Deno.test("ninguem reseta os proprios fatores, mesmo admin em aal2", () => {
  const r = decidirReset({
    ...base,
    papeisDoChamador: ["admin"],
    idDoAlvo: "u-admin",
  });
  assertEquals(r.ok, false);
  if (!r.ok) {
    assertEquals(r.status, 400);
    assertEquals(r.codigo, "ALVO_E_CHAMADOR");
  }
});

Deno.test("a ordem das recusas e papel > aal2 > auto-reset", () => {
  const r = decidirReset({
    ...base,
    papeisDoChamador: ["operator"],
    aalDoChamador: "aal1",
    idDoAlvo: "u-admin",
  });
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.codigo, "PAPEL_INSUFICIENTE");
});
