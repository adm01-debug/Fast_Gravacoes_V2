import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { entregarItem, type ResultadoItem } from "./queueProcessor.ts";

/** Estreita o resultado para a forma de falha; falha o teste se deu certo. */
function falha(r: ResultadoItem): Extract<ResultadoItem, { ok: false }> {
  if (r.ok) throw new Error("esperava falha, veio sucesso");
  return r;
}

function resposta(status: number, corpo = ""): Response {
  return new Response(corpo, { status });
}

const ITEM_EMAIL = {
  id: "q1",
  channel: "email",
  severity: "high",
  recipient: "operador@empresa.com",
  payload: { subject: "Teste", html: "<p>oi</p>" },
};

Deno.test("email sem RESEND_API_KEY nao entrega e nao marca sucesso", async () => {
  const r = await entregarItem(ITEM_EMAIL, { resendApiKey: null });
  assertEquals(r.ok, false);
  assertEquals(falha(r).motivo, "provider_not_configured");
});

Deno.test("whatsapp nao tem provedor: falha explicita em vez de falso sucesso", async () => {
  const r = await entregarItem({ ...ITEM_EMAIL, channel: "whatsapp" }, { resendApiKey: "re_x" });
  assertEquals(r.ok, false);
  assertEquals(falha(r).motivo, "provider_not_configured");
});

Deno.test("destinatario invalido nao chega ao provedor", async () => {
  let chamou = false;
  const r = await entregarItem(
    { ...ITEM_EMAIL, recipient: "sem-arroba" },
    {
      resendApiKey: "re_x",
      fetchImpl: (() => {
        chamou = true;
        return Promise.resolve(resposta(200));
      }) as unknown as typeof fetch,
    },
  );
  assertEquals(r.ok, false);
  assertEquals(falha(r).motivo, "email_invalido");
  assertEquals(chamou, false);
});

Deno.test("envia o e-mail com o destino e o assunto do payload", async () => {
  let corpo: { to?: string[]; subject?: string; html?: string } = {};
  const r = await entregarItem(ITEM_EMAIL, {
    resendApiKey: "re_x",
    fetchImpl: ((_url: string, init?: RequestInit) => {
      corpo = JSON.parse(String(init?.body));
      return Promise.resolve(resposta(200));
    }) as unknown as typeof fetch,
  });
  assertEquals(r.ok, true);
  assertEquals(corpo.to, ["operador@empresa.com"]);
  assertEquals(corpo.subject, "Teste");
  assertEquals(corpo.html, "<p>oi</p>");
});

Deno.test("erro do provedor vira falha de envio, nao sucesso", async () => {
  const r = await entregarItem(ITEM_EMAIL, {
    resendApiKey: "re_x",
    fetchImpl: (() => Promise.resolve(resposta(422, "invalid from"))) as unknown as typeof fetch,
  });
  assertEquals(r.ok, false);
  assertEquals(falha(r).motivo, "falha_envio");
  assertEquals(falha(r).erro.includes("invalid from"), true);
});

Deno.test("excecao de rede vira falha de envio", async () => {
  const r = await entregarItem(ITEM_EMAIL, {
    resendApiKey: "re_x",
    fetchImpl: (() => Promise.reject(new Error("ECONNRESET"))) as unknown as typeof fetch,
  });
  assertEquals(r.ok, false);
  assertEquals(falha(r).motivo, "falha_envio");
});

Deno.test("usa assunto e corpo padrao quando o payload nao os traz", async () => {
  let corpo: { subject?: string; html?: string } = {};
  await entregarItem(
    { ...ITEM_EMAIL, payload: null },
    {
      resendApiKey: "re_x",
      fetchImpl: ((_url: string, init?: RequestInit) => {
        corpo = JSON.parse(String(init?.body));
        return Promise.resolve(resposta(200));
      }) as unknown as typeof fetch,
    },
  );
  assertEquals(corpo.subject, "Alerta TPM (high)");
  assertEquals(corpo.html, "Notificacao de manutencao TPM.");
});
