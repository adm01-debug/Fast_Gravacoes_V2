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
  lockoutRequestSchema,
  authHookPasswordVerificationSchema,
  mensagemLegadaSecurityAlert,
  mensagemLegadaSendEmailReport,
  newDeviceAlertSchema,
  parseOrError,
  pdfGeneratorSchema,
  securityAlertSchema,
  sendEmailReportSchema,
  tpmNotificationsSchema,
  tpmNotificationTestSchema,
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

// ── check-login-lockout ───────────────────────────────────────────────────

Deno.test("check-login-lockout: o gate do login Google manda e-mail vazio e passa (A.15.41)", () => {
  // Corpo exato de AuthService.checkPreAuthGate. Recusado com 422, o navegador
  // segue para o OAuth sem avaliar IP bloqueado, allowlist nem pais.
  assertEquals(aceita(lockoutRequestSchema, { email: "", action: "check" }), true);
  assertEquals(aceita(lockoutRequestSchema, { email: "a@b.com", action: "check" }), true);
  assertEquals(aceita(lockoutRequestSchema, { email: "nao-e-email", action: "check" }), false);
  assertEquals(aceita(lockoutRequestSchema, { action: "check" }), false);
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

Deno.test("auto-promote-jobs: aceita o carimbo que o cron poe no corpo", () => {
  // AT.50: `app_private.enfileirar_cron` manda
  // `{"_cron_funcao":"auto-promote-jobs"}` no corpo. Antes deste campo o
  // `.strict()` devolvia `unrecognized_key` e a rotina de fallback tomava 400 a
  // cada 5 min, parando o rebalanceamento da fila sem ninguem ver.
  const r = autoPromoteJobsSchema.safeParse({ _cron_funcao: "auto-promote-jobs" });
  assertEquals(r.success, true);
  assertEquals(r.success && r.data.techniqueId, undefined);

  // O carimbo convive com o filtro por tecnica.
  const comTecnica = autoPromoteJobsSchema.safeParse({
    _cron_funcao: "auto-promote-jobs",
    techniqueId: "laser-co2",
  });
  assertEquals(comTecnica.success && comTecnica.data.techniqueId, "laser-co2");

  // E o `.strict()` continua recusando chave de verdade desconhecida.
  assertEquals(codigos(autoPromoteJobsSchema, { _cron_func: "x" })["_cron_func"], "unrecognized_key");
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

// A v1 agora so sai para quem a pede (`x-contract-version: 1`); sem cabecalho
// o padrao e a v2. Estes casos travam que a mensagem antiga continua intacta
// para quem ainda depende dela.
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
    const parsed = await parseOrError(schema as any, pedido(corpo, "1"), {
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
  // Corpo que nem e JSON continua 400 (nao e falha de campo), agora no
  // envelope da v2, que e o padrao.
  assertEquals(parsed.response?.status, 400);
  assertEquals((await parsed.response!.json()).error.code, "INVALID_JSON");
});

Deno.test("parseOrError: corpo vazio continua valendo como objeto vazio", async () => {
  // O cron chama sem corpo; o default do schema precisa entrar.
  // deno-lint-ignore no-explicit-any
  const parsed = await parseOrError(calculateRankingsSchema as any, pedido(""), { corsHeaders: CORS });
  assertEquals(parsed.response, null);
  assertEquals((parsed.data as { ranking_type: string }).ranking_type, "weekly");
});

// ── security-alert ────────────────────────────────────────────────────────

Deno.test("security-alert: evento valido passa e evento fora do enum e recusado", () => {
  assertEquals(
    aceita(securityAlertSchema, { event_type: "login_success", severity: "info" }),
    true,
  );
  assertEquals(
    codigos(securityAlertSchema, { event_type: "qualquer_coisa", severity: "info" }).event_type,
    "invalid_value",
  );
  assertEquals(
    codigos(securityAlertSchema, { event_type: "login_success", severity: "altissima" }).severity,
    "invalid_value",
  );
});

Deno.test("security-alert: campo ausente, tipo errado e valor vazio", () => {
  // Ausente: `camposDeZod` separa "nao veio" de "veio errado".
  const ausentes = codigos(securityAlertSchema, {});
  assertEquals(ausentes.event_type, "required");
  assertEquals(ausentes.severity, "required");
  // Tipo errado na raiz.
  assertEquals(codigos(securityAlertSchema, "nao sou objeto").body, "invalid_type");
  // Valor vazio em campo de enum nao vira "required": o campo veio.
  assertEquals(
    codigos(securityAlertSchema, { event_type: "", severity: "" }).event_type,
    "invalid_value",
  );
});

Deno.test("security-alert: notification_test exige canal e status", () => {
  assertEquals(
    aceita(securityAlertSchema, {
      event_type: "notification_test",
      severity: "info",
      channel: "email",
      status: "success",
    }),
    true,
  );
  const faltando = codigos(securityAlertSchema, {
    event_type: "notification_test",
    severity: "info",
  });
  assertEquals(faltando.channel, "required");
  assertEquals(faltando.status, "required");
  // Canal fora da allowlist continua recusado.
  assertEquals(
    codigos(securityAlertSchema, {
      event_type: "notification_test",
      severity: "info",
      channel: "pombo-correio",
      status: "success",
    }).channel,
    "invalid_value",
  );
  // Fora dessa trilha, canal e status nao sao exigidos.
  assertEquals(aceita(securityAlertSchema, { event_type: "logout", severity: "info" }), true);
});

Deno.test("security-alert: geo_blocked exige pais e acao", () => {
  assertEquals(
    aceita(securityAlertSchema, {
      event_type: "geo_blocked",
      severity: "warning",
      country_code: "RU",
      action: "login",
    }),
    true,
  );
  const faltando = codigos(securityAlertSchema, {
    event_type: "geo_blocked",
    severity: "warning",
  });
  assertEquals(faltando.country_code, "required");
  assertEquals(faltando.action, "required");
  // Valor vazio tambem e recusado (antes `!payload.country_code` fazia isso).
  const vazios = codigos(securityAlertSchema, {
    event_type: "geo_blocked",
    severity: "warning",
    country_code: "",
    action: "",
  });
  assertEquals(vazios.country_code, "too_small");
  assertEquals(vazios.action, "too_small");
});

Deno.test("security-alert: v1 devolve a mesma mensagem de antes, por campo", () => {
  assertEquals(
    mensagemLegadaSecurityAlert([{ field: "event_type", code: "invalid_value", message: "x" }]),
    "Invalid event_type",
  );
  assertEquals(
    mensagemLegadaSecurityAlert([{ field: "severity", code: "invalid_value", message: "x" }]),
    "Invalid severity",
  );
  assertEquals(
    mensagemLegadaSecurityAlert([{ field: "channel", code: "required", message: "x" }]),
    "Invalid channel or status",
  );
  assertEquals(
    mensagemLegadaSecurityAlert([{ field: "country_code", code: "required", message: "x" }]),
    "Invalid geo event",
  );
  assertEquals(
    mensagemLegadaSecurityAlert([{ field: "body", code: "invalid_type", message: "x" }]),
    "Invalid request body",
  );
  // event_type tem precedencia sobre os demais, como os `if` antigos.
  assertEquals(
    mensagemLegadaSecurityAlert([
      { field: "event_type", code: "invalid_value", message: "x" },
      { field: "severity", code: "invalid_value", message: "x" },
    ]),
    "Invalid event_type",
  );
});

Deno.test("security-alert: JSON ilegivel continua 'Invalid request body' na v1", async () => {
  const r = await parseOrError(securityAlertSchema, pedido("{nao e json", "1"), {
    corsHeaders: CORS,
    mensagemLegada: mensagemLegadaSecurityAlert,
    mensagemJsonInvalida: "Invalid request body",
  });
  assertEquals(r.response?.status, 400);
  const corpo = await r.response!.json();
  assertEquals(corpo.error, "Invalid request body");

  // Na v2 (o padrao) o mesmo corpo ilegivel sai no envelope novo, ainda em 400.
  const v2 = await parseOrError(securityAlertSchema, pedido("{nao e json"), {
    corsHeaders: CORS,
    mensagemJsonInvalida: "Invalid request body",
  });
  assertEquals(v2.response?.status, 400);
  assertEquals((await v2.response!.json()).error.message, "Invalid request body");
});

Deno.test("security-alert: v1 em contrato invalido mantem status 400 e a mensagem do campo", async () => {
  const r = await parseOrError(
    securityAlertSchema,
    pedido(JSON.stringify({ event_type: "nao_existe", severity: "info" }), "1"),
    { corsHeaders: CORS, mensagemLegada: mensagemLegadaSecurityAlert },
  );
  assertEquals(r.response?.status, 400);
  const corpo = await r.response!.json();
  assertEquals(corpo.error, "Invalid event_type");
});

Deno.test("security-alert: v2 devolve 422 com os campos nomeados", async () => {
  const r = await parseOrError(securityAlertSchema, pedido(JSON.stringify({}), "2"), {
    corsHeaders: CORS,
    mensagemLegada: mensagemLegadaSecurityAlert,
  });
  assertEquals(r.response?.status, 422);
  const corpo = await r.response!.json();
  assertEquals(corpo.ok, false);
  assertEquals(corpo.error.code, "VALIDATION_FAILED");
  assertEquals(corpo.error.fields.map((f: { field: string }) => f.field), ["event_type", "severity"]);
});

// ── send-email-report ─────────────────────────────────────────────────────

const RELATORIO_OK = {
  report_type: "weekly",
  recipients: ["alguem@exemplo.com"],
  start_date: "2026-01-01",
  end_date: "2026-01-07",
};

Deno.test("send-email-report: payload valido passa, inclusive com data com hora", () => {
  assertEquals(aceita(sendEmailReportSchema, RELATORIO_OK), true);
  assertEquals(
    aceita(sendEmailReportSchema, {
      ...RELATORIO_OK,
      start_date: "2026-01-01T03:00:00.000Z",
      end_date: "2026-01-07T03:00:00.000Z",
    }),
    true,
  );
});

Deno.test("send-email-report: campo ausente, tipo errado e valor vazio", () => {
  const ausentes = codigos(sendEmailReportSchema, {});
  assertEquals(ausentes.report_type, "required");
  assertEquals(ausentes.recipients, "required");
  assertEquals(ausentes.start_date, "required");
  assertEquals(ausentes.end_date, "required");
  // Tipo errado: recipients como string, nao array.
  assertEquals(
    codigos(sendEmailReportSchema, { ...RELATORIO_OK, recipients: "alguem@exemplo.com" }).recipients,
    "invalid_type",
  );
  // Lista vazia e lista com e-mail invalido.
  assertEquals(codigos(sendEmailReportSchema, { ...RELATORIO_OK, recipients: [] }).recipients, "too_small");
  assertEquals(
    codigos(sendEmailReportSchema, { ...RELATORIO_OK, recipients: ["sem-arroba"] })["recipients[0]"],
    "invalid_format",
  );
  // Data vazia nao passa na regex.
  assertEquals(codigos(sendEmailReportSchema, { ...RELATORIO_OK, start_date: "" }).start_date, "invalid_format");
});

Deno.test("send-email-report: intervalo invertido e recusado no campo end_date", () => {
  const mapa = codigos(sendEmailReportSchema, {
    ...RELATORIO_OK,
    start_date: "2026-02-10",
    end_date: "2026-02-01",
  });
  assertEquals(mapa.end_date, "custom");
  // Mesmo dia continua valido (o antigo era `>`, nao `>=`).
  assertEquals(
    aceita(sendEmailReportSchema, { ...RELATORIO_OK, start_date: "2026-02-01", end_date: "2026-02-01" }),
    true,
  );
});

Deno.test("send-email-report: filtros opcionais so aceitam UUID", () => {
  assertEquals(
    aceita(sendEmailReportSchema, {
      ...RELATORIO_OK,
      technique_ids: ["3f2504e0-4f89-41d3-9a0c-0305e82c3301"],
    }),
    true,
  );
  assertEquals(
    codigos(sendEmailReportSchema, { ...RELATORIO_OK, technique_ids: ["nao-e-uuid"] })["technique_ids[0]"],
    "invalid_format",
  );
  assertEquals(
    codigos(sendEmailReportSchema, { ...RELATORIO_OK, machine_ids: [42] })["machine_ids[0]"],
    "invalid_type",
  );
  // Ausente continua opcional.
  assertEquals(aceita(sendEmailReportSchema, RELATORIO_OK), true);
});

Deno.test("send-email-report: v1 devolve a mesma mensagem de antes, por campo", () => {
  const m = (field: string, code = "invalid_value") =>
    mensagemLegadaSendEmailReport([{ field, code, message: "x" }]);
  assertEquals(m("report_type"), "Invalid report_type");
  assertEquals(m("recipients"), "Informe ao menos um destinatário com e-mail válido");
  assertEquals(m("recipients[2]"), "Informe ao menos um destinatário com e-mail válido");
  assertEquals(m("start_date"), "start_date must be a valid ISO date string");
  assertEquals(m("end_date", "invalid_format"), "end_date must be a valid ISO date string");
  assertEquals(m("end_date", "custom"), "start_date must not be after end_date");
  assertEquals(m("technique_ids[0]"), "technique_ids must be an array of UUIDs");
  assertEquals(m("machine_ids"), "machine_ids must be an array of UUIDs");
  assertEquals(m("body", "invalid_type"), "Invalid request body");
});

Deno.test("send-email-report: objeto ja lido entra no parseOrError e sai no formato unico", async () => {
  // Aqui o corpo ja foi lido pelo handler, entao nao ha cabecalho para ler: a
  // versao vem de `contractVersion` no contexto. Sem ela, o padrao (v2).
  const v2 = await parseOrError(sendEmailReportSchema, { ...RELATORIO_OK, report_type: "anual" }, {
    corsHeaders: CORS,
    mensagemLegada: mensagemLegadaSendEmailReport,
  });
  assertEquals(v2.response?.status, 422);
  const corpoV2 = await v2.response!.json();
  assertEquals(corpoV2.error.code, "VALIDATION_FAILED");
  assertEquals(corpoV2.error.fields[0].field, "report_type");

  const v1 = await parseOrError(sendEmailReportSchema, { ...RELATORIO_OK, report_type: "anual" }, {
    corsHeaders: CORS,
    contractVersion: 1,
    mensagemLegada: mensagemLegadaSendEmailReport,
  });
  assertEquals(v1.response?.status, 400);
  assertEquals((await v1.response!.json()).error, "Invalid report_type");
});

// ── tpm-notifications ─────────────────────────────────────────────────────

Deno.test("tpm-notifications: corpo vazio cai no default 'run'", () => {
  const r = tpmNotificationsSchema.safeParse({});
  assertEquals(r.success && r.data.action, "run");
  assertEquals(r.success && r.data.recipient, undefined);
});

Deno.test("tpm-notifications: acao de teste exige acao conhecida", () => {
  assertEquals(
    aceita(tpmNotificationsSchema, { action: "test", recipient: "a@b.com", machine_id: "m1" }),
    true,
  );
  assertEquals(codigos(tpmNotificationsSchema, { action: "apagar_tudo" }).action, "invalid_value");
  // Enum do zod 4 nao separa tipo errado de valor fora da lista.
  assertEquals(codigos(tpmNotificationsSchema, { action: 7 }).action, "invalid_value");
  // Valor vazio tambem nao e acao valida.
  assertEquals(codigos(tpmNotificationsSchema, { action: "" }).action, "invalid_value");
});

Deno.test("tpm-notifications: destinatario de teste precisa ser e-mail", () => {
  assertEquals(codigos(tpmNotificationsSchema, { recipient: "sem-arroba" }).recipient, "invalid_format");
  assertEquals(aceita(tpmNotificationsSchema, { recipient: null }), true);
});

Deno.test("tpm-notifications: JSON ilegivel vira 400, nao mais um {} silencioso", async () => {
  const r = await parseOrError(tpmNotificationsSchema, pedido("{", "1"), {
    corsHeaders: CORS,
    mensagemLegada: "Corpo JSON invalido.",
    mensagemJsonInvalida: "Corpo JSON invalido.",
  });
  assertEquals(r.response?.status, 400);
  assertEquals((await r.response!.json()).error, "Corpo JSON invalido.");

  const v2 = await parseOrError(tpmNotificationsSchema, pedido("{"), {
    corsHeaders: CORS,
    mensagemJsonInvalida: "Corpo JSON invalido.",
  });
  assertEquals(v2.response?.status, 400);
  assertEquals((await v2.response!.json()).error.code, "INVALID_JSON");
});

// ── tpm-notification-test ─────────────────────────────────────────────────

Deno.test("tpm-notification-test: canal da ponte e obrigatorio e restrito", () => {
  assertEquals(aceita(tpmNotificationTestSchema, { channel: "email" }), true);
  assertEquals(aceita(tpmNotificationTestSchema, { channel: "whatsapp" }), true);
  // Push nao passa por provedor externo: continua fora.
  assertEquals(codigos(tpmNotificationTestSchema, { channel: "push" }).channel, "invalid_value");
  assertEquals(codigos(tpmNotificationTestSchema, {}).channel, "required");
  assertEquals(codigos(tpmNotificationTestSchema, { channel: "" }).channel, "invalid_value");
  assertEquals(codigos(tpmNotificationTestSchema, { channel: 1 }).channel, "invalid_value");
});

Deno.test("tpm-notification-test: recipient_ids fora de array era 500 e agora e recusado", () => {
  assertEquals(
    codigos(tpmNotificationTestSchema, { channel: "email", recipient_ids: "abc" }).recipient_ids,
    "invalid_type",
  );
  assertEquals(
    codigos(tpmNotificationTestSchema, { channel: "email", recipient_ids: ["abc"] })["recipient_ids[0]"],
    "invalid_format",
  );
  assertEquals(
    aceita(tpmNotificationTestSchema, {
      channel: "email",
      recipient_ids: ["3f2504e0-4f89-41d3-9a0c-0305e82c3301"],
    }),
    true,
  );
  // Lista ausente ou vazia continua valida: o teste vai para o solicitante.
  assertEquals(aceita(tpmNotificationTestSchema, { channel: "email", recipient_ids: [] }), true);
  assertEquals(aceita(tpmNotificationTestSchema, { channel: "email", machine_id: null }), true);
});

// ── auth-hooks-password-verification ──────────────────────────────────────

Deno.test("auth-hook: payload do Supabase passa e escalar e recusado", () => {
  assertEquals(aceita(authHookPasswordVerificationSchema, { email: "a@b.com" }), true);
  // Campos extras do hook (id, aud, ...) nao sao barrados.
  assertEquals(
    aceita(authHookPasswordVerificationSchema, { email: "a@b.com", aud: "authenticated", id: "x" }),
    true,
  );
  // Login por telefone: sem e-mail o hook libera, entao o schema aceita.
  assertEquals(aceita(authHookPasswordVerificationSchema, { phone: "+5511999999999" }), true);
  assertEquals(aceita(authHookPasswordVerificationSchema, {}), true);
  // O buraco que existia: escalar passava e o login saia liberado com 200.
  assertEquals(aceita(authHookPasswordVerificationSchema, "x"), false);
  assertEquals(aceita(authHookPasswordVerificationSchema, 42), false);
  assertEquals(aceita(authHookPasswordVerificationSchema, null), false);
  // Tipo errado em campo conhecido tambem e recusado.
  assertEquals(codigos(authHookPasswordVerificationSchema, { email: 10 }).email, "invalid_type");
});
