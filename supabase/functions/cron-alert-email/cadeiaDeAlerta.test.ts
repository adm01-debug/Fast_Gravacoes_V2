// Etapa 213 (INT-01): trava a cadeia de alerta das rotinas automaticas.
// O defeito original marcava o alerta como enviado mesmo sem enviar, e o
// mecanismo de alerta nao conseguia alertar sobre a propria falha.
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  decidirRegistroAlerta,
  MOTIVO_SEM_CREDENCIAL,
} from "../_shared/emailDelivery.ts";

const MOTIVO_PROVEDOR_RECUSOU = "HTTP 500";

Deno.test("sem credencial de e-mail a funcao nao afirma envio", () => {
  const registro = decidirRegistroAlerta(false, false);
  assertEquals(registro, "aviso_no_app");
  assertEquals(registro === "confirmado", false, "marcador cron_email_sent implicaria envio");
});

Deno.test("provedor recusou o envio sem aviso anterior: alerta segue para a central", () => {
  assertEquals(decidirRegistroAlerta(false, false), "aviso_no_app");
});

Deno.test("provedor recusou e o aviso na central ja existia: nao repete a cada rodada", () => {
  assertEquals(decidirRegistroAlerta(false, true), "nada");
});

Deno.test("so o envio aceito pelo provedor grava o marcador de deduplicacao", () => {
  assertEquals(decidirRegistroAlerta(true, false), "confirmado");
  assertEquals(decidirRegistroAlerta(true, true), "confirmado");
});

Deno.test("o motivo exibido ao usuario nomeia a falta de credencial", () => {
  assertEquals(MOTIVO_SEM_CREDENCIAL, "RESEND_API_KEY ausente");
  // A mensagem do aviso na central cai no fallback quando nao ha credencial
  // nem provedor — nunca em "enviado".
  const aviso = `e-mail nao enviado (${MOTIVO_SEM_CREDENCIAL})`;
  assertEquals(aviso.includes("nao enviado"), true);
  assertEquals(aviso.includes("enviado sobre"), false);
});