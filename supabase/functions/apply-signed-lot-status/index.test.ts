/**
 * AT.28 - o contrato que a assinatura eletronica exige antes de tocar no banco.
 * Se o schema afrouxar, um cliente consegue trocar status de lote sem motivo
 * registrado, sem limite de lote ou com status inventado - e a trilha de
 * auditoria (21 CFR Part 11) deixa de existir.
 */
import { assertEquals } from "jsr:@std/assert@1";

import { bodySchema, statusDestinoSchema } from "./index.ts";

const uuid = "3f1e6c1a-9b2d-4c7e-8a51-0d6b2f4e9c33";
const valido = {
  password: "senha-do-assinante",
  reason: "lote vencido, retirado de circulacao",
  new_status: "blocked",
  lot_ids: [uuid],
};

Deno.test("payload completo passa", () => {
  assertEquals(bodySchema.safeParse(valido).success, true);
});

Deno.test("senha vazia e recusada", () => {
  assertEquals(bodySchema.safeParse({ ...valido, password: "" }).success, false);
});

Deno.test("motivo curto demais e recusado (auditoria sem lastro)", () => {
  assertEquals(bodySchema.safeParse({ ...valido, reason: "ok" }).success, false);
});

Deno.test("motivo com mais de 2000 caracteres e recusado", () => {
  assertEquals(bodySchema.safeParse({ ...valido, reason: "x".repeat(2001) }).success, false);
});

Deno.test("motivo so com espacos e recusado", () => {
  assertEquals(bodySchema.safeParse({ ...valido, reason: "        " }).success, false);
});

Deno.test("lista de lotes vazia e recusada", () => {
  assertEquals(bodySchema.safeParse({ ...valido, lot_ids: [] }).success, false);
});

Deno.test("mais de 500 lotes e recusado", () => {
  const muitos = Array.from({ length: 501 }, () => uuid);
  assertEquals(bodySchema.safeParse({ ...valido, lot_ids: muitos }).success, false);
});

Deno.test("500 lotes ainda passam (limite e inclusivo)", () => {
  const limite = Array.from({ length: 500 }, () => uuid);
  assertEquals(bodySchema.safeParse({ ...valido, lot_ids: limite }).success, true);
});

Deno.test("id de lote que nao e uuid e recusado", () => {
  assertEquals(bodySchema.safeParse({ ...valido, lot_ids: ["lote-1"] }).success, false);
});

Deno.test("status fora do enum e recusado", () => {
  assertEquals(bodySchema.safeParse({ ...valido, new_status: "deleted" }).success, false);
});

Deno.test("os cinco status assinaveis sao aceitos", () => {
  for (const status of ["consumed", "quarantine", "blocked", "active", "expired"]) {
    assertEquals(statusDestinoSchema.safeParse(status).success, true, status);
  }
});
