import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { handler } from "./index.ts";
import { requestJson, runContractSuite } from "../_shared/test-utils.ts";

// Etapa 300: o handler assina o corpo com HMAC-SHA256 usando
// WEBHOOK_SECRET_<SOURCE> desde o hardening. Os testes de contrato antigos
// mandavam o payload cru, levavam 401 e nunca eram executados pela CI
// (o job deno-tests cobria apenas _shared/*.test.ts). Aqui os segredos sao
// definidos e a assinatura e calculada do mesmo jeito que o fornecedor real.
export const WEBHOOK_TEST_SECRET = "test-webhook-secret";
const SECRETS: Record<string, string> = {
  EXTERNAL_SYSTEM: WEBHOOK_TEST_SECRET,
  STRIPE: WEBHOOK_TEST_SECRET,
};

for (const [source, secret] of Object.entries(SECRETS)) {
  Deno.env.set(`WEBHOOK_SECRET_${source}`, secret);
}

// O handler cria o cliente Supabase no topo do modulo. Sem estes valores o
// createClient lanca "supabaseUrl is required" e todo contrato vira 500.
// Aqui e so o formato da URL: nenhuma requisicao sai do processo.
if (!Deno.env.get("SUPABASE_URL")) {
  Deno.env.set("SUPABASE_URL", "http://localhost:54321");
}
if (!Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
}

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
  // Fonte desconhecida nao tem segredo: vai com uma assinatura qualquer, senao para no 401.
  headers["x-webhook-signature"] = secret ? await sign(secret, body) : "00";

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

// O handler recusa com 401 (WEBHOOK_SECRET_* ausente e depois HMAC inválido)
// antes de chegar à validação de contrato. Os casos válidos existem para provar
// que o payload aceito chega ao 200 — então a requisição precisa ser assinada.
Deno.test({
  name: "webhook-handler: valid external_system payload",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    Deno.env.set("WEBHOOK_SECRET_EXTERNAL_SYSTEM", WEBHOOK_TEST_SECRET);
    const payload = {
      source: "external_system",
      event: "JOB_CREATED",
      data: { id: "123", title: "Novo negocio" }
    };
    await testSignedContract(payload, 200, "Should accept valid external_system payload");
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
  name: "webhook-handler: Dados da fonte invalidos",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    // `stripe` e a unica fonte com schema de `data`; payload sem `id` e recusado.
    const payload = {
      source: "stripe",
      event: "checkout.session.completed",
      data: { title: "Sem id" }
    };
    const { body } = await testSignedContract(payload, 400, "Should reject data without id");
    assertEquals(body.error, "Invalid data payload for source");
  }
});

Deno.test({
  name: "webhook-handler: Missing required fields",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const payload = {
      source: "external_system"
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
      headers: { "Content-Type": "application/json", "x-webhook-signature": "00" }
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
      source: "external_system",
      event: "JOB_CREATED",
      data: { id: "123", title: "Novo negocio" },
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
      source: "external_system",
      event: "JOB_CREATED",
      data: { id: "123", title: "Novo negocio" },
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

// A.22b.74: contrato HTTP da function no harness generico.
runContractSuite("webhook-handler", handler, [
  {
    nome: "POST com JSON invalido devolve 400",
    montar: () =>
      new Request("http://localhost:8000", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-webhook-signature": "00" },
        body: "isto nao e json",
      }),
    esperado: 400,
    verificar: (_resp, corpo) => {
      assertEquals((corpo as { error?: string }).error, "Invalid JSON payload");
    },
  },
  {
    nome: "POST sem assinatura devolve 401, mesmo com fonte desconhecida ou corpo ilegivel",
    montar: () =>
      requestJson("POST", {
        source: "fonte_que_nao_existe",
        event: "x",
        data: { id: "123" },
      }),
    esperado: 401,
    verificar: (_resp, corpo) => {
      assertEquals((corpo as { error?: string }).error, "Invalid signature");
    },
  },
  {
    nome: "assinatura errada devolve 401 sem dizer o que esta errado no aviso",
    montar: () =>
      new Request("http://localhost:8000", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-webhook-signature": "00" },
        body: JSON.stringify({ source: "stripe", data: { title: "sem evento e sem id" } }),
      }),
    esperado: 401,
    verificar: (_resp, corpo) => {
      assertEquals((corpo as { error?: string }).error, "Invalid signature");
      assertEquals("details" in (corpo as Record<string, unknown>), false);
    },
  },
]);
