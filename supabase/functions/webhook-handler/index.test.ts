import { assert, assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { handler } from "./index.ts";
import { testContract } from "../_shared/test-utils.ts";

// Cliente Supabase falso: o handler só usa `.rpc`/`.from().select()/.insert()`
// para rate limit e auditoria. Sem stub, o SDK real derrubava o handler antes
// de qualquer validação ("supabaseUrl is required.") e os 5 testes falhavam.
// deno-lint-ignore no-explicit-any
const fakeSupabase = () => {
  const inserted: Array<{ table: string; row: Record<string, unknown> }> = [];
  const from = (table: string) => {
    const query: any = {
      select: () => query,
      eq: () => query,
      gte: () => query,
      then: (resolve: (v: unknown) => unknown) => resolve({ count: 0, data: [], error: null }),
      insert: (row: Record<string, unknown>) => {
        inserted.push({ table, row });
        return Promise.resolve({ error: null });
      },
    };
    return query;
  };
  const client = {
    from,
    rpc: () => Promise.resolve({ data: 0, error: new Error("rpc indisponivel no stub") }),
  };
  return { client, inserted };
};

const deps = () => ({ createClient: () => fakeSupabase().client });

const sign = async (secret: string, body: string) => {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return Array.from(new Uint8Array(mac)).map(b => b.toString(16).padStart(2, "0")).join("");
};

const withSecret = async (name: string, fn: () => Promise<void>) => {
  const previous = Deno.env.get(name);
  Deno.env.set(name, "test-secret");
  try {
    await fn();
  } finally {
    if (previous === undefined) Deno.env.delete(name);
    else Deno.env.set(name, previous);
  }
};

const signedRequest = async (secretVar: string, payload: unknown) => {
  const body = JSON.stringify(payload);
  const signature = await sign(Deno.env.get(secretVar) ?? "", body);
  return new Request("http://localhost:8000", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json", "x-webhook-signature": signature },
  });
};

Deno.test({
  name: "webhook-handler: Valid bitrix24 payload",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withSecret("WEBHOOK_SECRET_BITRIX24", async () => {
      const payload = {
        source: "bitrix24",
        event: "ONCRMDEALADD",
        data: { id: "123", title: "New Deal" },
      };
      const resp = await handler(await signedRequest("WEBHOOK_SECRET_BITRIX24", payload), deps());
      assertEquals(resp.status, 200);
      const body = await resp.json();
      assertEquals(body.status, "logged_only");
      assertEquals(body.event, "ONCRMDEALADD");
    });
  },
});

Deno.test({
  name: "webhook-handler: Valid stripe payload",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withSecret("WEBHOOK_SECRET_STRIPE", async () => {
      const payload = {
        source: "stripe",
        event: "checkout.session.completed",
        data: { id: "cs_123" },
      };
      const resp = await handler(await signedRequest("WEBHOOK_SECRET_STRIPE", payload), deps());
      assertEquals(resp.status, 200);
    });
  },
});

Deno.test({
  name: "webhook-handler: assinatura ausente ou invalida devolve 401",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await withSecret("WEBHOOK_SECRET_BITRIX24", async () => {
      const payload = { source: "bitrix24", event: "ONCRMDEALADD", data: { id: "1" } };
      const req = new Request("http://localhost:8000", {
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "Content-Type": "application/json", "x-webhook-signature": "00ff" },
      });
      const resp = await handler(req, deps());
      assertEquals(resp.status, 401);
      assertEquals((await resp.json()).error, "Invalid signature");
    });
  },
});

Deno.test({
  name: "webhook-handler: fonte sem segredo configurado devolve 401",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const previous = Deno.env.get("WEBHOOK_SECRET_STRIPE");
    Deno.env.delete("WEBHOOK_SECRET_STRIPE");
    try {
      const payload = { source: "stripe", event: "test", data: {} };
      const resp = await handler(
        await signedRequest("WEBHOOK_SECRET_STRIPE", payload).catch(() => null) ??
          new Request("http://localhost:8000", { method: "POST", body: JSON.stringify(payload) }),
        deps(),
      );
      assertEquals(resp.status, 401);
      assertEquals((await resp.json()).error, "Webhook source not configured");
    } finally {
      if (previous !== undefined) Deno.env.set("WEBHOOK_SECRET_STRIPE", previous);
    }
  },
});

Deno.test({
  name: "webhook-handler: Invalid source",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = { source: "invalid_source", event: "test", data: {} };
    const { body } = await testContract(req => handler(req, deps()), payload, 400, "Should reject unknown source");
    assertEquals(body.error, "Contract validation failed");
  },
});

Deno.test({
  name: "webhook-handler: Missing required fields",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = { source: "bitrix24" };
    const { body } = await testContract(req => handler(req, deps()), payload, 400, "Should reject missing required fields");
    assertEquals(body.error, "Contract validation failed");
  },
});

Deno.test({
  name: "webhook-handler: Malformed JSON",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const req = new Request("http://localhost:8000", {
      method: "POST",
      body: "{ malformed json }",
      headers: { "Content-Type": "application/json" },
    });
    const resp = await handler(req, deps());
    assertEquals(resp.status, 400);
    const body = await resp.json();
    assertEquals(body.error, "Invalid JSON payload");
  },
});
