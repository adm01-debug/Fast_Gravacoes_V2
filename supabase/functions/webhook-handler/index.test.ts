import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { handler } from "./index.ts";
import { testContract } from "../_shared/test-utils.ts";

// O handler recusa com 401 (WEBHOOK_SECRET_* ausente e depois HMAC inválido)
// antes de chegar à validação de contrato. Os casos válidos existem para provar
// que o payload aceito chega ao 200 — então a requisição precisa ser assinada.
export const WEBHOOK_TEST_SECRET = "test-webhook-secret";

async function assinar(body: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const buf = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
  return Array.from(buf).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function testContractAssinado(payload: unknown, source: string, expectedStatus: number, description: string) {
  const body = JSON.stringify(payload);
  const req = new Request("http://localhost:8000", {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/json",
      "x-webhook-signature": await assinar(body, WEBHOOK_TEST_SECRET),
    },
  });
  const resp = await handler(req);
  assertEquals(resp.status, expectedStatus, `Contract failed: ${description}. Expected ${expectedStatus} but got ${resp.status}`);
  const parsed = await resp.json();
  return { status: resp.status, body: parsed, source };
}

Deno.test({
  name: "webhook-handler: Valid bitrix24 payload",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    Deno.env.set("WEBHOOK_SECRET_BITRIX24", WEBHOOK_TEST_SECRET);
    const payload = {
      source: "bitrix24",
      event: "ONCRMDEALADD",
      data: { id: "123", title: "New Deal" }
    };
    await testContractAssinado(payload, "bitrix24", 200, "Should accept valid Bitrix24 payload");
  }
});

Deno.test({
  name: "webhook-handler: Valid stripe payload",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    Deno.env.set("WEBHOOK_SECRET_STRIPE", WEBHOOK_TEST_SECRET);
    const payload = {
      source: "stripe",
      event: "checkout.session.completed",
      data: { id: "cs_123" }
    };
    await testContractAssinado(payload, "stripe", 200, "Should accept valid Stripe payload");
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
    const { body } = await testContract(handler, payload, 400, "Should reject unknown source");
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
    const { body } = await testContract(handler, payload, 400, "Should reject missing required fields");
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
