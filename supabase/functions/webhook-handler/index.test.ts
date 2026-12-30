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
  /** Versão de contrato a pedir; ausente = o padrão do projeto (v2). */
  versao?: "1" | "2",
) {
  const body = JSON.stringify(payload);
  const source = (payload as { source: string }).source;
  const secret = SECRETS[source.toUpperCase()];
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (versao) headers["x-contract-version"] = versao;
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
    // Padrão do projeto: 422 no formato único, com o campo nomeado.
    const { body } = await testSignedContract(payload, 422, "Should reject unknown source");
    assertEquals(body.error.code, "VALIDATION_FAILED");
    assertEquals((body.error.fields as Array<{ field: string }>).some((c) => c.field === "source"), true);
    // E a v1, para quem a pede, segue igual ao que era.
    const v1 = await testSignedContract(payload, 400, "v1 continua 400", "1");
    assertEquals(v1.body.error, "Contract validation failed");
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
    const { body } = await testSignedContract(payload, 422, "Should reject data without id");
    assertEquals(body.error.message, "Invalid data payload for source");
    const v1 = await testSignedContract(payload, 400, "v1 continua 400", "1");
    assertEquals(v1.body.error, "Invalid data payload for source");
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
    const { body } = await testSignedContract(payload, 422, "Should reject missing required fields");
    assertEquals(body.error.code, "VALIDATION_FAILED");
    // Campo ausente sai como `required`, um por campo que faltou.
    const faltando = (body.error.fields as Array<{ field: string; code: string }>)
      .filter((c) => c.code === "required").map((c) => c.field);
    assertEquals(faltando.includes("event"), true);
    assertEquals(faltando.includes("data"), true);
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
    // Corpo que nem é JSON continua 400 (não é falha de campo), no envelope da v2.
    assertEquals(resp.status, 400);
    const body = await resp.json();
    assertEquals(body.error.code, "INVALID_JSON");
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

// ── Versionamento de contrato (v1 legado / v2 com lista de campos) ─────────
// Os testes acima travam a v1: status 400 e `{error, details, requestId}`. É o
// que os provedores já consomem e continua sendo o padrão sem cabeçalho. Os
// casos abaixo cobrem a v2 — 422 e envelope com `error.fields` — e provam que
// as duas convivem enquanto a v1 não é desligada.

async function postAssinado(payload: unknown, headersExtra: Record<string, string> = {}) {
  const body = JSON.stringify(payload);
  const source = (payload as { source?: string }).source ?? "external_system";
  const secret = SECRETS[source.toUpperCase()];
  const headers: Record<string, string> = { "Content-Type": "application/json", ...headersExtra };
  if (secret) headers["x-webhook-signature"] = await sign(secret, body);
  const resp = await handler(new Request("http://localhost:8000", { method: "POST", body, headers }));
  return { status: resp.status, headers: resp.headers, body: await resp.json() };
}

const SEM_EVENT_NEM_DATA = { source: "external_system" };

Deno.test({
  name: "webhook-handler: v2 devolve 422 com codigo, mensagem e lista de campos",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const r = await postAssinado(SEM_EVENT_NEM_DATA, { "x-contract-version": "2" });
    assertEquals(r.status, 422);
    assertEquals(r.body.ok, false);
    assertEquals(r.body.error.code, "VALIDATION_FAILED");
    assertEquals(typeof r.body.error.message, "string");
    assertEquals(r.body.meta.contractVersion, 2);
    assertEquals(r.headers.get("x-contract-version"), "2");
    const campos = (r.body.error.fields as Array<{ field: string; code: string }>);
    assertEquals(campos.map((c) => c.field).sort(), ["data", "event"]);
    assertEquals(campos.every((c) => c.code === "required"), true);
  },
});

Deno.test({
  name: "webhook-handler: v2 separa tipo errado de campo ausente",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const r = await postAssinado(
      { source: "external_system", event: 123, data: "nao e objeto" },
      { "x-contract-version": "2" },
    );
    assertEquals(r.status, 422);
    const porCampo = Object.fromEntries(
      (r.body.error.fields as Array<{ field: string; code: string }>).map((c) => [c.field, c.code]),
    );
    assertEquals(porCampo.event, "invalid_type");
    assertEquals(porCampo.data, "invalid_type");
  },
<<<<<<< HEAD
=======
]);

// ── Versionamento de contrato (v1 legado / v2 com lista de campos) ─────────
// Os testes acima travam a v1: status 400 e `{error, details, requestId}`. É o
// que os provedores já consomem e continua sendo o padrão sem cabeçalho. Os
// casos abaixo cobrem a v2 — 422 e envelope com `error.fields` — e provam que
// as duas convivem enquanto a v1 não é desligada.

async function postAssinado(payload: unknown, headersExtra: Record<string, string> = {}) {
  const body = JSON.stringify(payload);
  const source = (payload as { source?: string }).source ?? "external_system";
  const secret = SECRETS[source.toUpperCase()];
  const headers: Record<string, string> = { "Content-Type": "application/json", ...headersExtra };
  if (secret) headers["x-webhook-signature"] = await sign(secret, body);
  const resp = await handler(new Request("http://localhost:8000", { method: "POST", body, headers }));
  return { status: resp.status, headers: resp.headers, body: await resp.json() };
}

const SEM_EVENT_NEM_DATA = { source: "external_system" };

Deno.test({
  name: "webhook-handler: v2 devolve 422 com codigo, mensagem e lista de campos",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const r = await postAssinado(SEM_EVENT_NEM_DATA, { "x-contract-version": "2" });
    assertEquals(r.status, 422);
    assertEquals(r.body.ok, false);
    assertEquals(r.body.error.code, "VALIDATION_FAILED");
    assertEquals(typeof r.body.error.message, "string");
    assertEquals(r.body.meta.contractVersion, 2);
    assertEquals(r.headers.get("x-contract-version"), "2");
    const campos = (r.body.error.fields as Array<{ field: string; code: string }>);
    assertEquals(campos.map((c) => c.field).sort(), ["data", "event"]);
    assertEquals(campos.every((c) => c.code === "required"), true);
  },
});

Deno.test({
  name: "webhook-handler: v2 separa tipo errado de campo ausente",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const r = await postAssinado(
      { source: "external_system", event: 123, data: "nao e objeto" },
      { "x-contract-version": "2" },
    );
    assertEquals(r.status, 422);
    const porCampo = Object.fromEntries(
      (r.body.error.fields as Array<{ field: string; code: string }>).map((c) => [c.field, c.code]),
    );
    assertEquals(porCampo.event, "invalid_type");
    assertEquals(porCampo.data, "invalid_type");
  },
>>>>>>> cd36c6d0bf (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)
});

Deno.test({
  name: "webhook-handler: v2 marca valor vazio fora do enum de source",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const r = await postAssinado({ source: "", event: "x", data: {} }, { "x-contract-version": "2" });
    assertEquals(r.status, 422);
    const campos = r.body.error.fields as Array<{ field: string; code: string }>;
    assertEquals(campos.some((c) => c.field === "source" && c.code === "invalid_value"), true);
  },
});

Deno.test({
  name: "webhook-handler: v2 reporta data invalida da fonte com caminho do campo",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    Deno.env.set("WEBHOOK_SECRET_STRIPE", WEBHOOK_TEST_SECRET);
    const r = await postAssinado(
      { source: "stripe", event: "checkout.session.completed", data: { title: "Sem id" } },
      { "x-contract-version": "2" },
    );
    assertEquals(r.status, 422);
    assertEquals(r.body.error.message, "Invalid data payload for source");
    const campos = r.body.error.fields as Array<{ field: string }>;
    assertEquals(campos.some((c) => c.field === "data.id"), true);
  },
});

Deno.test({
  name: "webhook-handler: v1 explicita e identica a v1 implicita (retrocompatibilidade)",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    // O padrão passou a ser a v2, então "implícita" agora é 422; a v1 segue
    // atendida byte a byte para quem a pedir, que é a retrocompatibilidade
    // enquanto ela é descontinuada.
    const implicita = await postAssinado(SEM_EVENT_NEM_DATA);
    const explicita = await postAssinado(SEM_EVENT_NEM_DATA, { "x-contract-version": "1" });
    assertEquals(implicita.status, 422);
    assertEquals(explicita.status, 400);
    assertEquals(explicita.body.error, "Contract validation failed");
    assertEquals(typeof explicita.body.details, "object");
    assertEquals("ok" in explicita.body, false);
    assertEquals(implicita.body.ok, false);
    // v1 responde, mas avisa que está a caminho da saída; a v2 não.
    assertEquals(explicita.headers.get("Deprecation"), "true");
    assertEquals(implicita.headers.get("Deprecation"), null);
  },
});

Deno.test({
  name: "webhook-handler: JSON ilegivel continua 400 tambem na v2",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const resp = await handler(new Request("http://localhost:8000", {
      method: "POST",
      body: "{ malformed json }",
      headers: { "Content-Type": "application/json", "x-contract-version": "2" },
    }));
    assertEquals(resp.status, 400);
    const body = await resp.json();
    assertEquals(body.error.code, "INVALID_JSON");
  },
});

Deno.test({
  name: "webhook-handler: versao de contrato inexistente e recusada com 400",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const r = await postAssinado(SEM_EVENT_NEM_DATA, { "x-contract-version": "3" });
    assertEquals(r.status, 400);
    assertEquals(r.body.error.code, "UNSUPPORTED_CONTRACT_VERSION");
  },
});

Deno.test({
  name: "webhook-handler: query contract_version=2 tambem seleciona a v2",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const body = JSON.stringify(SEM_EVENT_NEM_DATA);
    const resp = await handler(new Request("http://localhost:8000/?contract_version=2", {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": await sign(WEBHOOK_TEST_SECRET, body),
      },
    }));
    assertEquals(resp.status, 422);
    assertEquals((await resp.json()).meta.contractVersion, 2);
  },
});
