import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { verificarAssinaturaAuthHook } from "./authHookSignature.ts";

const SEGREDO_BRUTO = "chave-de-teste-do-hook";
const SEGREDO = "v1,whsec_" + btoa(SEGREDO_BRUTO);
const ID = "msg_123";
const TS = 1_800_000_000;
const CORPO = JSON.stringify({ user: { id: "u1", email: "a@b.com" } });

async function assinar(id: string, ts: number, corpo: string, chave = SEGREDO_BRUTO): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(chave),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${corpo}`));
  return "v1," + btoa(String.fromCharCode(...new Uint8Array(sig)));
}

Deno.test("aceita assinatura valida dentro da janela", async () => {
  const r = await verificarAssinaturaAuthHook({
    segredo: SEGREDO,
    id: ID,
    timestamp: String(TS),
    assinatura: await assinar(ID, TS, CORPO),
    corpo: CORPO,
    agoraSegundos: TS,
  });
  assertEquals(r.ok, true);
});

Deno.test("aceita segredo sem o prefixo v1,whsec_", async () => {
  const r = await verificarAssinaturaAuthHook({
    segredo: btoa(SEGREDO_BRUTO),
    id: ID,
    timestamp: String(TS),
    assinatura: await assinar(ID, TS, CORPO),
    corpo: CORPO,
    agoraSegundos: TS,
  });
  assertEquals(r.ok, true);
});

Deno.test("rejeita corpo alterado depois da assinatura", async () => {
  const sig = await assinar(ID, TS, CORPO);
  const r = await verificarAssinaturaAuthHook({
    segredo: SEGREDO,
    id: ID,
    timestamp: String(TS),
    assinatura: sig,
    corpo: CORPO + " ",
    agoraSegundos: TS,
  });
  assertEquals(r.ok, false);
  assertEquals(r.motivo, "assinatura_invalida");
});

Deno.test("rejeita assinatura feita com outro segredo", async () => {
  const r = await verificarAssinaturaAuthHook({
    segredo: SEGREDO,
    id: ID,
    timestamp: String(TS),
    assinatura: await assinar(ID, TS, CORPO, "outra-chave"),
    corpo: CORPO,
    agoraSegundos: TS,
  });
  assertEquals(r.ok, false);
  assertEquals(r.motivo, "assinatura_invalida");
});

Deno.test("rejeita replay com timestamp fora da janela", async () => {
  const r = await verificarAssinaturaAuthHook({
    segredo: SEGREDO,
    id: ID,
    timestamp: String(TS),
    assinatura: await assinar(ID, TS, CORPO),
    corpo: CORPO,
    agoraSegundos: TS + 6 * 60,
  });
  assertEquals(r.ok, false);
  assertEquals(r.motivo, "timestamp_vencido");
});

Deno.test("rejeita timestamp nao numerico", async () => {
  const r = await verificarAssinaturaAuthHook({
    segredo: SEGREDO,
    id: ID,
    timestamp: "abc",
    assinatura: await assinar(ID, TS, CORPO),
    corpo: CORPO,
    agoraSegundos: TS,
  });
  assertEquals(r.motivo, "timestamp_invalido");
});

Deno.test("falha fechada quando o segredo nao esta configurado", async () => {
  const r = await verificarAssinaturaAuthHook({
    segredo: undefined,
    id: ID,
    timestamp: String(TS),
    assinatura: await assinar(ID, TS, CORPO),
    corpo: CORPO,
    agoraSegundos: TS,
  });
  assertEquals(r.ok, false);
  assertEquals(r.motivo, "sem_segredo");
});

Deno.test("rejeita quando faltam headers de assinatura", async () => {
  const r = await verificarAssinaturaAuthHook({
    segredo: SEGREDO,
    id: null,
    timestamp: String(TS),
    assinatura: null,
    corpo: CORPO,
    agoraSegundos: TS,
  });
  assertEquals(r.motivo, "sem_assinatura");
});

Deno.test("aceita quando uma das multiplas assinaturas confere", async () => {
  const boa = await assinar(ID, TS, CORPO);
  const ruim = await assinar(ID, TS, CORPO, "outra-chave");
  const r = await verificarAssinaturaAuthHook({
    segredo: SEGREDO,
    id: ID,
    timestamp: String(TS),
    assinatura: `${ruim} ${boa}`,
    corpo: CORPO,
    agoraSegundos: TS,
  });
  assert(r.ok);
});
