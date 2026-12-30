import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import {
  estadoAposFalha,
  STATUS_REPROCESSAVEIS,
  TETO_TENTATIVAS_PADRAO,
  tentativasEsgotadas,
  tetoDeTentativas,
} from "./index.ts";

const AGORA = new Date("2026-12-02T12:00:00.000Z");

Deno.test({
  name: "fila rele o que falhou: 'failed' entra nos status reprocessaveis (etapa 133 regressão)",
  sanitizeOps: false,
  sanitizeResources: false,
  fn() {
    // Antes a consulta era .eq('status','pending'): o item gravado como
    // 'failed' no catch nunca voltava a ser lido.
    assertEquals(STATUS_REPROCESSAVEIS.includes("pending"), true);
    assertEquals(STATUS_REPROCESSAVEIS.includes("failed"), true);
  },
});

Deno.test({
  name: "estadoAposFalha: com tentativa restante volta para 'pending' e segue na fila",
  sanitizeOps: false,
  sanitizeResources: false,
  fn() {
    const estado = estadoAposFalha({ retry_count: 1, max_retries: 3 }, null, AGORA, "timeout");

    assertEquals(estado.status, "pending");
    assertEquals(estado.retry_count, 2);
    assertEquals(estado.processed_at, null);
    assertEquals(estado.error_log, "timeout");
    // Backoff exponencial: 2^2 = 4 minutos depois da tentativa.
    assertEquals(estado.next_retry_at, "2026-12-02T12:04:00.000Z");
  },
});

Deno.test({
  name: "estadoAposFalha: na ultima tentativa encerra como 'failed' com processed_at",
  sanitizeOps: false,
  sanitizeResources: false,
  fn() {
    const estado = estadoAposFalha({ retry_count: 2, max_retries: 3 }, null, AGORA, "sem provedor");

    assertEquals(estado.status, "failed");
    assertEquals(estado.retry_count, 3);
    assertEquals(estado.processed_at, AGORA.toISOString());
  },
});

Deno.test({
  name: "tetoDeTentativas: config de negocio > coluna max_retries > padrao",
  sanitizeOps: false,
  sanitizeResources: false,
  fn() {
    assertEquals(tetoDeTentativas({ retry_count: 0, max_retries: 3 }, 5), 5);
    assertEquals(tetoDeTentativas({ retry_count: 0, max_retries: 7 }, null), 7);
    assertEquals(tetoDeTentativas({ retry_count: 0, max_retries: null }, null), TETO_TENTATIVAS_PADRAO);
    // Config invalida (0 ou negativo) nao derruba o teto para zero.
    assertEquals(tetoDeTentativas({ retry_count: 0, max_retries: 3 }, 0), 3);
  },
});

Deno.test({
  name: "tentativasEsgotadas: teto vem do banco, nao do 3 fixo no codigo",
  sanitizeOps: false,
  sanitizeResources: false,
  fn() {
    // Com max_retries 5, a 4a tentativa ainda e permitida — o .lt('retry_count', 3)
    // da consulta antiga descartava este item.
    assertEquals(tentativasEsgotadas({ retry_count: 3, max_retries: 5 }, null), false);
    assertEquals(tentativasEsgotadas({ retry_count: 5, max_retries: 5 }, null), true);
    assertEquals(tentativasEsgotadas({ retry_count: 3, max_retries: 3 }, null), true);
    assertEquals(tentativasEsgotadas({ retry_count: null, max_retries: null }, null), false);
  },
});
