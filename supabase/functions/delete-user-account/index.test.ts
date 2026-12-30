/**
 * A.17.42 / LGPD.3 - as recusas da eliminacao de conta e a neutralizacao do Auth.
 * Se uma porta abrir, um usuario comum ou sem MFA apaga/anonimiza conta alheia;
 * se o e-mail neutro colidir ou o banimento sumir, o titular continua entrando.
 */
import { assertEquals, assertMatch, assertNotEquals } from "jsr:@std/assert@1";
import {
  BAN_DURATION,
  DOMINIO_ANONIMIZADO,
  decidirEliminacao,
  eliminacaoSuspensa,
  emailAnonimizado,
  mapearErroDaRpc,
  metadadosAnonimizados,
} from "./index.ts";

const base = { idDoChamador: "u-admin", idDoAlvo: "u-titular", aalDoChamador: "aal2" as const };

Deno.test("admin em aal2 elimina outro usuario", () => {
  assertEquals(decidirEliminacao({ ...base, papeisDoChamador: ["admin"] }).ok, true);
});

Deno.test("operator, manager e coordinator nao eliminam (403 PAPEL_INSUFICIENTE)", () => {
  for (const papel of ["operator", "manager", "coordinator"]) {
    const r = decidirEliminacao({ ...base, papeisDoChamador: [papel] });
    assertEquals(r.ok, false);
    if (!r.ok) {
      assertEquals(r.status, 403);
      assertEquals(r.codigo, "PAPEL_INSUFICIENTE");
    }
  }
});

Deno.test("sem papel nenhum nao elimina", () => {
  const r = decidirEliminacao({ ...base, papeisDoChamador: [] });
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.codigo, "PAPEL_INSUFICIENTE");
});

Deno.test("admin em aal1 nao elimina (403 AAL2_NECESSARIO)", () => {
  const r = decidirEliminacao({ ...base, papeisDoChamador: ["admin"], aalDoChamador: "aal1" });
  assertEquals(r.ok, false);
  if (!r.ok) {
    assertEquals(r.status, 403);
    assertEquals(r.codigo, "AAL2_NECESSARIO");
    assertEquals(/duas etapas/.test(r.erro), true);
  }
});

Deno.test("aal ausente no token conta como aal1", () => {
  const r = decidirEliminacao({ ...base, papeisDoChamador: ["admin"], aalDoChamador: undefined });
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.codigo, "AAL2_NECESSARIO");
});

Deno.test("ninguem elimina os proprios dados por aqui, nem admin em aal2", () => {
  const r = decidirEliminacao({ ...base, papeisDoChamador: ["admin"], idDoAlvo: "u-admin" });
  assertEquals(r.ok, false);
  if (!r.ok) {
    assertEquals(r.status, 400);
    assertEquals(r.codigo, "ALVO_E_CHAMADOR");
  }
});

Deno.test("a ordem das recusas e papel > aal2 > auto-alvo", () => {
  const r = decidirEliminacao({
    ...base,
    papeisDoChamador: ["operator"],
    aalDoChamador: "aal1",
    idDoAlvo: "u-admin",
  });
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.codigo, "PAPEL_INSUFICIENTE");
});

Deno.test("e-mail neutro e unico, idempotente e de dominio reservado (.invalid)", () => {
  const a = "11111111-1111-1111-1111-111111111111";
  const b = "22222222-2222-2222-2222-222222222222";
  assertEquals(emailAnonimizado(a), emailAnonimizado(a));
  assertNotEquals(emailAnonimizado(a), emailAnonimizado(b));
  assertMatch(emailAnonimizado(a), /^anonimizado\+[0-9a-f-]+@anonimizado\.lgpd\.invalid$/);
  assertEquals(emailAnonimizado(a).endsWith("@" + DOMINIO_ANONIMIZADO), true);
});

Deno.test("metadados neutros nao guardam nome/email/avatar antigos e marcam a anonimizacao", () => {
  const agora = new Date("2026-12-22T12:00:00.000Z");
  const m = metadadosAnonimizados(agora);
  assertEquals(m.lgpd_anonimizado, true);
  assertEquals(m.lgpd_anonimizado_em, "2026-12-22T12:00:00.000Z");
  assertEquals(m.full_name, "Usuario anonimizado (LGPD)");
  assertEquals("email" in m, false);
  assertEquals("avatar_url" in m, false);
});

Deno.test("banimento tem formato de duracao do GoTrue e cobre decadas", () => {
  assertMatch(BAN_DURATION, /^\d{5,}h$/);
  assertEquals(Number(BAN_DURATION.replace("h", "")) >= 24 * 365 * 50, true);
});

Deno.test("erros da RPC viram o envelope certo", () => {
  assertEquals(mapearErroDaRpc({ message: "MFA_REQUIRED: x" }).codigo, "MFA_REQUIRED");
  assertEquals(mapearErroDaRpc({ message: "MFA_REQUIRED: x" }).status, 403);
  assertEquals(mapearErroDaRpc({ message: "nao pode anonimizar o proprio usuario" }).codigo, "ALVO_E_CHAMADOR");
  assertEquals(mapearErroDaRpc({ message: "perfil nao encontrado" }).codigo, "ALVO_INEXISTENTE");
  assertEquals(mapearErroDaRpc({ code: "42501", message: "x" }).codigo, "PAPEL_INSUFICIENTE");
  assertEquals(mapearErroDaRpc({ message: "qualquer outra" }).codigo, "FALHA_PERFIL");
});

Deno.test("eliminacao de conta fica suspensa ate alguem ligar de proposito", () => {
  for (const valor of [undefined, "", "nao", "true"]) {
    assertEquals(eliminacaoSuspensa(valor)?.codigo, "ELIMINACAO_SUSPENSA");
  }
  assertEquals(eliminacaoSuspensa("sim"), null);
});
