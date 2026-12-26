/**
 * Testes de contrato dos endpoints que validavam o corpo à mão.
 *
 * Cada schema é exercitado com os quatro casos do pedido — payload válido,
 * campo ausente, tipo incorreto e valor vazio — e com os limites que a regra
 * antiga já tinha (allowlist, default, teto). Os casos de resposta (status,
 * envelope, versão) vivem em `contractError.test.ts`; aqui a conferência é do
 * contrato em si, mais a garantia de que a mensagem da v1 não mudou para o
 * cliente que já consome cada endpoint.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  adminResetMfaSchema,
  autoPromoteJobsSchema,
  calculateRankingsSchema,
  excelExportSchema,
  newDeviceAlertSchema,
  parseOrError,
  pdfGeneratorSchema,
} from "./validation.ts";
import { camposDeZod } from "./contractError.ts";

const CORS = { "Access-Control-Allow-Origin": "*" };

function pedido(corpo: string, versao?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (versao) headers["x-contract-version"] = versao;
  return new Request("https://exemplo.test/fn", { method: "POST", body: corpo, headers });
}

/** Mapa campo → code, do mesmo jeito que o cliente recebe em `error.fields`. */
function codigos(schema: { safeParse: (v: unknown) => { success: boolean; error?: unknown } }, entrada: unknown) {
  const r = schema.safeParse(entrada) as { success: boolean; error?: { issues: [] } };
  if (r.success) throw new Error("esperava falha de contrato");
  const mapa: Record<string, string> = {};
  for (const c of camposDeZod(r.error!, entrada)) mapa[c.field] = c.code;
  return mapa;
}

function aceita(schema: { safeParse: (v: unknown) => { success: boolean } }, entrada: unknown): boolean {
  return schema.safeParse(entrada).success;
}

// ── admin-reset-mfa ───────────────────────────────────────────────────────

Deno.test("admin-reset-mfa: aceita id, aceita e-mail, recusa nenhum dos dois", () => {
  assertEquals(aceita(adminResetMfaSchema, { userId: "abc" }), true);
  assertEquals(aceita(adminResetMfaSchema, { email: "Alguem@Exemplo.com" }), true);
  assertEquals(aceita(adminResetMfaSchema, {}), false);
  // Campo presente mas vazio continua sendo "nenhum alvo".
  assertEquals(aceita(adminResetMfaSchema, { userId: "", email: "" }), false);
  assertEquals(aceita(adminResetMfaSchema, { userId: "   " }), false);
});

Deno.test("admin-reset-mfa: e-mail chega normalizado e tipo errado e recusado", () => {
  const r = adminResetMfaSchema.safeParse({ email: "  ALGUEM@EXEMPLO.COM  " });
  assertEquals(r.success && r.data.email, "alguem@exemplo.com");
  assertEquals(codigos(adminResetMfaSchema, { userId: 123 }).userId, "invalid_type");
  assertEquals(codigos(adminResetMfaSchema, { email: { a: 1 } }).email, "invalid_type");
  assertEquals(aceita(adminResetMfaSchema, { email: "a".repeat(255) }), false);
});

// ── auto-promote-jobs ─────────────────────────────────────────────────────

Deno.test("auto-promote-jobs: corpo vazio e o rebalanceamento global", () => {
  // `{}` é o que o trigger `on_job_finished_promote` e o cron de fallback
  // mandam (`body := '{}'::jsonb`).
  const r = autoPromoteJobsSchema.safeParse({});
  assertEquals(r.success, true);
  assertEquals(r.success && r.data.techniqueId, undefined);
});

Deno.test("auto-promote-jobs: techniqueId presente so vale texto nao-vazio", () => {
  const ok = autoPromoteJobsSchema.safeParse({ techniqueId: "  laser-co2  " });
  assertEquals(ok.success && ok.data.techniqueId, "laser-co2");
  assertEquals(codigos(autoPromoteJobsSchema, { techniqueId: "" }).techniqueId, "too_small");
  assertEquals(codigos(autoPromoteJobsSchema, { techniqueId: "   " }).techniqueId, "too_small");
  assertEquals(codigos(autoPromoteJobsSchema, { techniqueId: 7 }).techniqueId, "invalid_type");
  assertEquals(codigos(autoPromoteJobsSchema, { techniqueId: null }).techniqueId, "invalid_type");
  assertEquals(aceita(autoPromoteJobsSchema, { techniqueId: "x".repeat(121) }), false);
});

Deno.test("auto-promote-jobs: campo a mais e recusado, nao ignorado", () => {
  // `.strict()`: um cliente que mande `technique_id` (nome errado) recebe erro
  // em vez de disparar o rebalanceamento global sem perceber.
  assertEquals(codigos(autoPromoteJobsSchema, { technique_id: "laser" })["technique_id"], "unrecognized_key");
});

Deno.test("auto-promote-jobs: corpo que nao e objeto aponta a raiz", () => {
  assertEquals(codigos(autoPromoteJobsSchema, [1, 2]).body, "invalid_type");
  assertEquals(codigos(autoPromoteJobsSchema, "texto").body, "invalid_type");
});

// ── calculate-rankings ────────────────────────────────────────────────────

Deno.test("calculate-rankings: ausente cai no default weekly", () => {
  const r = calculateRankingsSchema.safeParse({});
  assertEquals(r.success && r.data.ranking_type, "weekly");
});

Deno.test("calculate-rankings: so os tres tipos da allowlist", () => {
  for (const tipo of ["daily", "weekly", "monthly"]) {
    assertEquals(aceita(calculateRankingsSchema, { ranking_type: tipo }), true, tipo);
  }
  assertEquals(codigos(calculateRankingsSchema, { ranking_type: "yearly" }).ranking_type, "invalid_value");
  assertEquals(codigos(calculateRankingsSchema, { ranking_type: "Weekly" }).ranking_type, "invalid_value");
  // Antes, `""` caía no default por causa do `||` — valor errado virava
  // "weekly" calado. Agora é recusado.
  assertEquals(codigos(calculateRankingsSchema, { ranking_type: "" }).ranking_type, "invalid_value");
  assertEquals(codigos(calculateRankingsSchema, { ranking_type: 1 }).ranking_type, "invalid_value");
});

// ── new-device-alert ──────────────────────────────────────────────────────

Deno.test("new-device-alert: device_fingerprint e obrigatorio", () => {
  // Antes não era conferido: o corpo sem ele gravava uma linha com
  // fingerprint `undefined` e ainda disparava o e-mail de alerta.
  assertEquals(codigos(newDeviceAlertSchema, {}).device_fingerprint, "required");
  assertEquals(codigos(newDeviceAlertSchema, { device_fingerprint: "" }).device_fingerprint, "too_small");
  assertEquals(codigos(newDeviceAlertSchema, { device_fingerprint: "  " }).device_fingerprint, "too_small");
  assertEquals(codigos(newDeviceAlertSchema, { device_fingerprint: 9 }).device_fingerprint, "invalid_type");
  assertEquals(aceita(newDeviceAlertSchema, { device_fingerprint: "fp-123" }), true);
});

Deno.test("new-device-alert: campos de identidade do corpo sao descartados", () => {
  // `user_id`, `user_email` e `ip_address` vêm do JWT e do x-forwarded-for;
  // aceitar do corpo deixaria forjar registro e alerta para outro usuário.
  const r = newDeviceAlertSchema.safeParse({
    device_fingerprint: "fp-1",
    user_id: "00000000-0000-0000-0000-000000000000",
    user_email: "vitima@exemplo.com",
    ip_address: "1.2.3.4",
  });
  assertEquals(r.success, true);
  if (r.success) {
    assertEquals("user_id" in r.data, false);
    assertEquals("user_email" in r.data, false);
    assertEquals("ip_address" in r.data, false);
  }
});

Deno.test("new-device-alert: campos opcionais tem teto", () => {
  assertEquals(aceita(newDeviceAlertSchema, { device_fingerprint: "fp", user_agent: "x".repeat(513) }), false);
  assertEquals(aceita(newDeviceAlertSchema, { device_fingerprint: "fp", browser_name: "x".repeat(121) }), false);
  assertEquals(aceita(newDeviceAlertSchema, { device_fingerprint: "fp", user_agent: "Mozilla/5.0" }), true);
});

// ── pdf-generator ─────────────────────────────────────────────────────────

Deno.test("pdf-generator: type na allowlist, ausente e tipo errado", () => {
  for (const t of ["job-report", "quality-report", "maintenance-report"]) {
    assertEquals(aceita(pdfGeneratorSchema, { type: t }), true, t);
  }
  assertEquals(codigos(pdfGeneratorSchema, {}).type, "required");
  assertEquals(codigos(pdfGeneratorSchema, { type: "planilha" }).type, "invalid_value");
  assertEquals(codigos(pdfGeneratorSchema, { type: "" }).type, "invalid_value");
  assertEquals(codigos(pdfGeneratorSchema, { type: 3 }).type, "invalid_value");
});

Deno.test("pdf-generator: data e objeto e options segue aceito e descartado", () => {
  assertEquals(aceita(pdfGeneratorSchema, { type: "job-report", data: { id: "1" } }), true);
  assertEquals(codigos(pdfGeneratorSchema, { type: "job-report", data: "texto" }).data, "invalid_type");
  assertEquals(codigos(pdfGeneratorSchema, { type: "job-report", data: [1] }).data, "invalid_type");
  // `options` nunca foi lido (chegava como `_options`) — recusá-lo agora
  // quebraria um cliente que ainda o manda.
  assertEquals(aceita(pdfGeneratorSchema, { type: "job-report", options: { a: 1 } }), true);
});

// ── excel-export ──────────────────────────────────────────────────────────

Deno.test("excel-export: tabela precisa estar na allowlist", () => {
  assertEquals(aceita(excelExportSchema, { table: "jobs" }), true);
  assertEquals(codigos(excelExportSchema, {}).table, "required");
  assertEquals(codigos(excelExportSchema, { table: "profiles" }).table, "invalid_value");
  assertEquals(codigos(excelExportSchema, { table: "user_roles" }).table, "invalid_value");
  assertEquals(codigos(excelExportSchema, { table: "" }).table, "invalid_value");
  assertEquals(codigos(excelExportSchema, { table: ["jobs"] }).table, "invalid_value");
});

Deno.test("excel-export: columns so aceita identificador simples", () => {
  assertEquals(aceita(excelExportSchema, { table: "jobs", columns: ["id", "order_number"] }), true);
  assertEquals(aceita(excelExportSchema, { table: "jobs", columns: null }), true);
  // O select de relação embutida é o caso que a regra existe para barrar.
  assertEquals(codigos(excelExportSchema, { table: "jobs", columns: ["*, user_roles(role)"] })["columns[0]"], "invalid_format");
  assertEquals(codigos(excelExportSchema, { table: "jobs", columns: ["id", ""] })["columns[1]"], "invalid_format");
  assertEquals(codigos(excelExportSchema, { table: "jobs", columns: ["id", 2] })["columns[1]"], "invalid_type");
  assertEquals(codigos(excelExportSchema, { table: "jobs", columns: "id" }).columns, "invalid_type");
});

// ── resposta pelo parseOrError: mensagem da v1 preservada ──────────────────

Deno.test("parseOrError preserva a mensagem que cada endpoint ja devolvia na v1", async () => {
  const casos: Array<[string, unknown, string]> = [
    ["Tabela não permitida para exportação", excelExportSchema, '{"table":"profiles"}'],
    ["Tipo de relatório inválido", pdfGeneratorSchema, '{"type":"planilha"}'],
    ["ranking_type inválido. Use: daily, weekly ou monthly", calculateRankingsSchema, '{"ranking_type":"yearly"}'],
    ["techniqueId invalido", autoPromoteJobsSchema, '{"techniqueId":""}'],
    ["Informe o userId ou o e-mail do usuario.", adminResetMfaSchema, "{}"],
    ["Corpo da requisição inválido", newDeviceAlertSchema, "{}"],
  ];
  for (const [mensagem, schema, corpo] of casos) {
    // deno-lint-ignore no-explicit-any
    const parsed = await parseOrError(schema as any, pedido(corpo), {
      corsHeaders: CORS,
      requestId: "req-v1",
      mensagemLegada: mensagem,
    });
    assertEquals(parsed.data, null, mensagem);
    assertEquals(parsed.response?.status, 400, mensagem);
    const body = await parsed.response!.json();
    assertEquals(body.error, mensagem);
    assertEquals(body.requestId, "req-v1");
  }
});

Deno.test("parseOrError: os mesmos endpoints na v2 devolvem 422 com os campos", async () => {
  // deno-lint-ignore no-explicit-any
  const parsed = await parseOrError(excelExportSchema as any, pedido('{"table":"profiles","columns":["*, user_roles(role)"]}', "2"), {
    corsHeaders: CORS,
    requestId: "req-v2",
    mensagemLegada: "Tabela não permitida para exportação",
  });
  assertEquals(parsed.response?.status, 422);
  const body = await parsed.response!.json();
  assertEquals(body.error.code, "VALIDATION_FAILED");
  const campos = (body.error.fields as Array<{ field: string; code: string }>).map((c) => c.field);
  assertEquals(campos, ["columns[0]", "table"]);
});

Deno.test("parseOrError: JSON malformado nao vira mais corpo vazio", async () => {
  // `auto-promote-jobs` lia com `.catch(() => null)`: JSON quebrado virava
  // "sem corpo" e disparava o rebalanceamento global calado.
  // deno-lint-ignore no-explicit-any
  const parsed = await parseOrError(autoPromoteJobsSchema as any, pedido("{ quebrado"), {
    corsHeaders: CORS,
  });
  assertEquals(parsed.data, null);
  assertEquals(parsed.response?.status, 400);
  assertEquals((await parsed.response!.json()).error, "Invalid JSON payload");
});

Deno.test("parseOrError: corpo vazio continua valendo como objeto vazio", async () => {
  // O cron chama sem corpo; o default do schema precisa entrar.
  // deno-lint-ignore no-explicit-any
  const parsed = await parseOrError(calculateRankingsSchema as any, pedido(""), { corsHeaders: CORS });
  assertEquals(parsed.response, null);
  assertEquals((parsed.data as { ranking_type: string }).ranking_type, "weekly");
});
