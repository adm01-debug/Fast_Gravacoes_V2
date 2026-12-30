import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { handler } from "./index.ts";

// Etapa 300: o handler assina o corpo com HMAC-SHA256 usando
// WEBHOOK_SECRET_<SOURCE> desde o hardening. Os testes de contrato antigos
// mandavam o payload cru, levavam 401 e nunca eram executados pela CI
// (o job deno-tests cobria apenas _shared/*.test.ts). Aqui os segredos sao
// definidos e a assinatura e calculada do mesmo jeito que o fornecedor real.
const SECRETS: Record<string, string> = {
  BITRIX24: "test-bitrix24-webhook-secret",
  STRIPE: "test-stripe-webhook-secret",
};

for (const [source, secret] of Object.entries(SECRETS)) {
  Deno.env.set(`WEBHOOK_SECRET_${source}`, secret);
}

// O handler cria o cliente Supabase (rate limit) antes de validar a assinatura;
// sem estes dois o supabase-js lanca "supabaseUrl is required". A CI nao os
// define, entao o contrato falhava em todo runner limpo.
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:8000");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
// O handler cria o cliente Supabase (rate limit) antes de validar a assinatura;
// sem estes dois o supabase-js lanca "supabaseUrl is required". A CI nao os
// define, entao o contrato falhava em todo runner limpo.
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:8000");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");

async function sign(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** testContract do _shared nao envia assinatura; aqui montamos a requisicao assinada. */
async function testSignedContract(
  payload: unknown,
  expectedStatus: number,
  description: string,
) {
  const body = JSON.stringify(payload);
  const source = (payload as { source: string }).source;
  const secret = SECRETS[source.toUpperCase()];
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (secret) headers["x-webhook-signature"] = await sign(secret, body);

  const resp = await handler(new Request("http://localhost:8000", {
    method: "POST",
    body,
    headers,
  }));
  assertEquals(
    resp.status,
    expectedStatus,
    `Contract failed: ${description}. Expected ${expectedStatus} but got ${resp.status}`,
  );
  return { status: resp.status, body: await resp.json() };
}

Deno.test({
  name: "webhook-handler: Valid bitrix24 payload",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = {
      source: "bitrix24",
      event: "ONCRMDEALADD",
      data: { id: "123", title: "New Deal" }
    };
    await testSignedContract(payload, 200, "Should accept valid Bitrix24 payload");
  }
});

Deno.test({
  name: "webhook-handler: Valid stripe payload",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = {
      source: "stripe",
      event: "checkout.session.completed",
      data: { id: "cs_123" }
    };
    await testSignedContract(payload, 200, "Should accept valid Stripe payload");
  }
});

Deno.test({
  name: "webhook-handler: Invalid source",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = {
      source: "invalid_source",
      event: "test",
      data: {}
    };
    const { body } = await testSignedContract(payload, 400, "Should reject unknown source");
    assertEquals(body.error, "Contract validation failed");
  }
});

Deno.test({
  name: "webhook-handler: Missing required fields",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = {
      source: "bitrix24"
      // Missing event and data
    };
    const { body } = await testSignedContract(payload, 400, "Should reject missing required fields");
    assertEquals(body.error, "Contract validation failed");
  }
});

Deno.test({
  name: "webhook-handler: Malformed JSON",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const req = new Request("http://localhost:8000", {
      method: "POST",
      body: "{ malformed json }",
      headers: { "Content-Type": "application/json" }
    });
    const resp = await handler(req);
    assertEquals(resp.status, 400);
    const body = await resp.json();
    assertEquals(body.error, "Invalid JSON payload");
  }
});

Deno.test({
  name: "webhook-handler: valid payload without signature is rejected",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = {
      source: "bitrix24",
      event: "ONCRMDEALADD",
      data: { id: "123", title: "New Deal" },
    };
    const resp = await handler(new Request("http://localhost:8000", {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
    }));
    assertEquals(resp.status, 401);
    const body = await resp.json();
    assertEquals(body.error, "Invalid signature");
  },
});

Deno.test({
  name: "webhook-handler: wrong signature is rejected",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = {
      source: "bitrix24",
      event: "ONCRMDEALADD",
      data: { id: "123", title: "New Deal" },
    };
    const resp = await handler(new Request("http://localhost:8000", {
      method: "POST",
      body: JSON.stringify(payload),
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": await sign("segredo-errado", JSON.stringify(payload)),
      },
    }));
    assertEquals(resp.status, 401);
  },
});
