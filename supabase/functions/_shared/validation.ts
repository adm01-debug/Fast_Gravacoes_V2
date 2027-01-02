import { z, ZodTypeAny } from "npm:zod@4.6.7";
import {
  type CampoInvalido,
  camposDeZod,
  type ContractVersion,
  resolverVersaoDeContrato,
  respostaDeContratoInvalido,
  respostaDeJsonInvalido,
  respostaDeVersaoNaoSuportada,
} from "./contractError.ts";

export const stripeDataSchema = z.object({
  id: z.string(),
  object: z.string().optional(),
});

/**
 * A.13.66 — `stripeDataSchema` existia aqui sem
 * consumidor: `webhook-handler` aceitava qualquer `data` e só registrava. Agora
 * o handler valida o conteúdo conforme a `source` antes de processar.
 */
export type WebhookDataValidation =
  | { success: true }
  | { success: false; error: string; details: string[] };

type ZodIssueLike = { issues: Array<{ path: PropertyKey[]; message: string }> };

function falhaNoDados(erro: ZodIssueLike): WebhookDataValidation {
  return {
    success: false,
    error: "Invalid data payload for source",
    details: erro.issues.map((i) => `${i.path.map(String).join(".") || "data"}: ${i.message}`),
  };
}

export function validateWebhookData(source: string, data: unknown): WebhookDataValidation {
  if (source === "stripe") {
    const parsed = stripeDataSchema.safeParse(data);
    return parsed.success ? { success: true } : falhaNoDados(parsed.error);
  }
  return { success: true };
}

export const mlPredictionPayloadSchema = z.object({
  action: z.enum(["batch_analyze", "single_machine"]).default("batch_analyze"),
  machine_id: z.string().uuid().optional(),
  machine_ids: z.array(z.string().uuid()).max(10).optional(),
});

export type MLPredictionPayload = z.infer<typeof mlPredictionPayloadSchema>;

export const approvePasswordResetSchema = z.object({
  requestId: z.string().uuid("ID da solicitação inválido"),
  action: z.enum(["approve", "reject"]),
  rejectionReason: z.string().optional(),
  redirectUrl: z.string().url().optional(),
});

export type ApprovePasswordResetPayload = z.infer<typeof approvePasswordResetSchema>;

export const lockoutRequestSchema = z.object({
  // A.15.41: action=check aceita e-mail vazio como gate pre-OAuth (Google),
  // onde ainda nao existe e-mail — so IP, allowlist global e geo sao avaliados.
  // As demais acoes continuam exigindo e-mail valido (check-login-lockout/index.ts).
  email: z.union([z.string().email("E-mail inválido"), z.literal("")]),
  // `record_failure` saiu na etapa 058: era o navegador contando a falha de
  // senha sem provar que tentou, e qualquer um podia travar a conta alheia.
  // Quem conta agora e o gancho de autenticacao do Supabase
  // (`record_server_failure`), que so roda no servidor.
  action: z.enum(["check", "record_success", "record_server_failure"]),
  // A senha so e exigida em `record_server_failure`, onde a funcao confere no
  // Supabase Auth que ela realmente esta errada antes de contar a tentativa.
  password: z.string().min(1).max(1024).optional(),
});

export type LockoutRequestPayload = z.infer<typeof lockoutRequestSchema>;

export const validateIPRequestSchema = z.object({
  user_id: z.string().uuid().optional(),
  user_email: z.string().email("E-mail inválido"),
  user_agent: z.string().optional(),
  action: z.enum([
    "login_attempt",
    "login_success",
    "login_failed",
    "mfa_required",
    "mfa_failed",
    "mfa_success",
  ]),
  failure_reason: z.string().optional(),
});

export type ValidateIPRequestPayload = z.infer<typeof validateIPRequestSchema>;

// Payload de Database Webhook do Supabase (INSERT em tabela-monitorada).
// `record` é o objeto da linha; campos conhecidos são tipados, o restante
// passa pelo passthrough.
export const tpmAlertWebhookSchema = z.object({
  event_type: z.string().optional(),
  schema: z.string().optional(),
  table: z.string().optional(),
  // Colunas nullable do Postgres serializam como null no record — nullable()
  // é necessário além de optional() ou o payload falha com 400.
  record: z.object({
    machine_id: z.string().optional().nullable(),
    alert_type: z.string().optional().nullable(),
    message: z.string().optional().nullable(),
    severity: z.string().optional().nullable(),
    created_at: z.string().optional().nullable(),
  }).passthrough().optional().nullable(),
  old_record: z.record(z.string(), z.unknown()).optional().nullable(),
});

export type TpmAlertWebhookPayload = z.infer<typeof tpmAlertWebhookSchema>;

export const tpmExecutionAlertWebhookSchema = z.object({
  event_type: z.string().optional(),
  schema: z.string().optional(),
  table: z.string().optional(),
  record: z.object({
    // `id` da linha em tpm_execution_alerts: chave de idempotencia do aviso.
    id: z.string().optional().nullable(),
    execution_id: z.string().optional().nullable(),
    parameter_name: z.string().optional().nullable(),
    actual_value: z.string().optional().nullable(),
    expected_range: z.string().optional().nullable(),
    description: z.string().optional().nullable(),
    severity: z.string().optional().nullable(),
    created_at: z.string().optional().nullable(),
    evidence_urls: z.array(z.string()).optional().nullable(),
  }).passthrough().optional().nullable(),
  old_record: z.record(z.string(), z.unknown()).optional().nullable(),
});

export type TpmExecutionAlertWebhookPayload = z.infer<typeof tpmExecutionAlertWebhookSchema>;

/**
 * Etapa 065 — corpo aceito por `update-operator`. A funcao lia o corpo cru, com
 * a unica checagem `if (!operator_id)`: um id que nao fosse uuid chegava ao
 * `.eq('id', ...)` e um nome sem limite entrava no perfil. Os tetos de tamanho
 * acompanham o que a tela de edicao oferece (`EditOperatorModal`), nao o tipo
 * `text` da coluna.
 */
export const updateOperatorSchema = z.object({
  operator_id: z.string().uuid('ID do operador inválido'),
  full_name: z.string().trim().min(1, 'Nome é obrigatório').max(120, 'Nome muito longo'),
  phone: z.string().trim().max(30, 'Telefone muito longo').optional().nullable(),
});

export type UpdateOperatorPayload = z.infer<typeof updateOperatorSchema>;

/**
 * A.17.46 — corpo aceito por `create-operator`. A funcao desestruturava o JSON
 * e so checava "campo vazio": `email` podia ser objeto (a regex o convertia em
 * "[object Object]"), `password` podia ser numero (`password.length` era
 * undefined e passava pelo `>= 8`), `full_name` ia sem teto para o
 * `user_metadata` e `phone` nao tinha limite. Os tetos seguem o que a tela
 * `CreateOperatorModal` oferece; a senha repete a politica de
 * `src/lib/passwordPolicy.ts` e para em 72 bytes porque o bcrypt do GoTrue
 * trunca acima disso (senha longa viraria senha diferente na hora do login).
 */
export const createOperatorSchema = z.object({
  email: z
    .string({ error: 'Email é obrigatório' })
    .trim()
    .max(254, 'Email muito longo')
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Formato de email inválido'),
  password: z
    .string({ error: 'Senha é obrigatória' })
    .min(8, 'A senha deve ter no mínimo 8 caracteres')
    .max(72, 'A senha deve ter no máximo 72 caracteres')
    .regex(/[a-z]/, 'A senha deve conter letra minúscula, maiúscula e número')
    .regex(/[A-Z]/, 'A senha deve conter letra minúscula, maiúscula e número')
    .regex(/[0-9]/, 'A senha deve conter letra minúscula, maiúscula e número'),
  full_name: z
    .string({ error: 'Nome é obrigatório' })
    .trim()
    .min(1, 'Nome é obrigatório')
    .max(120, 'Nome muito longo'),
  phone: z.string().trim().max(30, 'Telefone muito longo').optional().nullable(),
});

export type CreateOperatorPayload = z.infer<typeof createOperatorSchema>;

/**
 * A.10.56 — corpo aceito por `send-push-notification`. A funcao desestruturava
 * o JSON confiando no tipo TypeScript, que nao existe em runtime: titulo sem
 * teto entrava em `push_notifications.title` e `data` podia levar qualquer
 * tamanho para dentro do payload cifrado de cada inscricao. Os limites seguem
 * o que a notificacao nativa exibe; campos desconhecidos sao descartados.
 */
export const pushNotificationPayloadSchema = z.object({
  user_id: z.string().uuid('user_id inválido').optional(),
  title: z.string().trim().min(1, 'Título é obrigatório').max(120, 'Título muito longo'),
  body: z.string().trim().min(1, 'Mensagem é obrigatória').max(500, 'Mensagem muito longa'),
  icon: z.string().trim().max(500, 'Ícone muito longo').optional(),
  data: z.record(z.string(), z.unknown())
    .refine((d) => JSON.stringify(d).length <= 2048, 'data muito grande (máx. 2 KB)')
    .optional(),
  broadcast: z.boolean().optional(),
});

export type PushNotificationPayload = z.infer<typeof pushNotificationPayloadSchema>;

/**
 * Etapa de contratos — schemas dos endpoints que validavam o corpo à mão.
 *
 * Cada um reproduz a regra que já existia no `index.ts` (allowlist, campo
 * obrigatório, default), agora como schema: o que muda é que o cliente passa a
 * receber QUAL campo falhou e por quê, em vez de uma frase só. A mensagem da
 * v1 é preservada por `ctx.mensagemLegada` em cada function, para a tela que
 * mostra esse texto não mudar.
 */

/** `admin-reset-mfa`: id OU e-mail, nunca nenhum dos dois (index.ts:126). */
export const adminResetMfaSchema = z.object({
  userId: z.string().trim().min(1).max(64).optional(),
  email: z.string().trim().toLowerCase().max(254).optional(),
}).refine((c) => Boolean(c.userId) || Boolean(c.email), {
  error: 'Informe o userId ou o e-mail do usuario.',
  path: ['userId'],
});

export type AdminResetMfaPayload = z.infer<typeof adminResetMfaSchema>;

/**
 * `auto-promote-jobs`: corpo vazio = rebalancear tudo (cron e botão global);
 * `techniqueId` presente só pode ser texto não-vazio. A function lia o corpo
 * com `.catch(() => null)`, então JSON malformado virava "sem corpo" e
 * disparava o rebalanceamento global calado — o comentário em index.ts:168
 * prometia 400. Com `parseOrError` o malformado volta a ser 400.
 */
export const autoPromoteJobsSchema = z.object({
  techniqueId: z.string().trim().min(1, 'techniqueId invalido').max(120).optional(),
  /**
   * AT.50: `app_private.enfileirar_cron` carimba o nome da funcao no CORPO do
   * pedido (`body := jsonb_build_object('_cron_funcao', ...)`, ver
   * 20261205141000_r8_cron_http_failure.sql:39-40), e a migration
   * 20261219220000_at50 converte toda rotina com `net.http_post` para ela.
   * Este e o unico schema `.strict()` do arquivo, entao era o unico endpoint
   * que recusava o carimbo: sem declarar o campo, a rotina de fallback passa a
   * receber 400 a cada 5 minutos e a fila de trabalhos para de rebalancear.
   * Declarado aqui em vez de afrouxar o `.strict()`, que segue recusando
   * qualquer outra chave (ex.: `technique_id`, nome errado).
   */
  _cron_funcao: z.string().trim().max(120).optional(),
}).strict();

export type AutoPromoteJobsPayload = z.infer<typeof autoPromoteJobsSchema>;

/** `calculate-rankings`: default 'weekly' quando ausente (index.ts:147). */
export const RANKING_TYPES = ['daily', 'weekly', 'monthly'] as const;

export const calculateRankingsSchema = z.object({
  ranking_type: z.enum(RANKING_TYPES, {
    error: 'ranking_type inválido. Use: daily, weekly ou monthly',
  }).default('weekly'),
});

export type CalculateRankingsPayload = z.infer<typeof calculateRankingsSchema>;

/**
 * `new-device-alert`: `device_fingerprint` era obrigatório de fato — ia direto
 * para o `.eq()` (index.ts:82) e para o insert (index.ts:121) — e nunca era
 * conferido: corpo sem ele gravava um dispositivo com fingerprint `undefined`.
 * Os campos de identidade (`user_id`, `user_email`, `ip_address`) não entram
 * aqui de propósito: vêm do JWT e do `x-forwarded-for`, nunca do corpo.
 */
export const newDeviceAlertSchema = z.object({
  device_fingerprint: z.string().trim().min(1, 'device_fingerprint é obrigatório').max(256),
  user_agent: z.string().max(512).optional(),
  browser_name: z.string().max(120).optional(),
  os_name: z.string().max(120).optional(),
  device_type: z.string().max(60).optional(),
  user_name: z.string().max(180).optional(),
});

export type NewDeviceAlertPayload = z.infer<typeof newDeviceAlertSchema>;

/**
 * `pdf-generator`: `type` na allowlist e `data` objeto. `options` era aceito,
 * nunca lido (chegava como `_options`) — segue aceito e descartado, para não
 * recusar um cliente que ainda o mande.
 */
export const PDF_REPORT_TYPES = ['job-report', 'quality-report', 'maintenance-report'] as const;

export const pdfGeneratorSchema = z.object({
  type: z.enum(PDF_REPORT_TYPES, { error: 'Tipo de relatório inválido' }),
  data: z.record(z.string(), z.unknown()).optional(),
  options: z.unknown().optional(),
});

export type PdfGeneratorPayload = z.infer<typeof pdfGeneratorSchema>;

/**
 * `excel-export`: tabela na allowlist e `columns` só com identificadores
 * simples — a regex barra select de relação embutida ("*, user_roles(role)"),
 * que pelo cliente de service role exfiltraria dado de junção.
 * `filters` fica como registro: o VALOR não é validável aqui (depende da
 * coluna) e segue indo por `.eq`/`.in` parametrizados.
 */
export const EXCEL_EXPORT_TABLES = [
  'jobs',
  'machines',
  'techniques',
  'maintenance_schedules',
  'maintenance_records',
  'production_lots',
  'energy_consumption',
  'spc_measurements',
  'operator_rankings',
  'shift_handovers',
] as const;

const IDENTIFICADOR_SIMPLES = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export const excelExportSchema = z.object({
  table: z.enum(EXCEL_EXPORT_TABLES, { error: 'Tabela não permitida para exportação' }),
  columns: z
    .array(z.string().regex(IDENTIFICADOR_SIMPLES, "Parâmetro 'columns' inválido"))
    .max(100)
    .nullable()
    .optional(),
  // A CHAVE do filtro continua conferida no handler (index.ts:99), que já tem
  // mensagem própria ("Chave de filtro inválida"); duplicar a regex aqui só
  // criaria duas fontes para a mesma regra. O VALOR não é validável em
  // contrato — depende da coluna — e segue por `.eq`/`.in` parametrizados.
  filters: z.record(z.string(), z.unknown()).nullable().optional(),
});

export type ExcelExportPayload = z.infer<typeof excelExportSchema>;

/**
 * `security-alert` — trilha de auditoria em `security_events`.
 * Os dois enums eram dois `Set` no handler; o bloco condicional de
 * `notification_test` e o de `geo_blocked` eram dois `if` com mensagem própria,
 * por isso viram `superRefine` (e não um `discriminatedUnion`: o tipo do evento
 * já é o enum e a maioria dos eventos não tem campo extra).
 */
export const SECURITY_EVENT_TYPES = [
  'login_success',
  'login_failed',
  'logout',
  'password_change',
  'mfa_enabled',
  'mfa_disabled',
  'new_device',
  'suspicious_activity',
  'rate_limit_exceeded',
  'permission_denied',
  'token_refresh',
  'electronic_signature',
  'reauth_success',
  'reauth_failed',
  'notification_test',
  'geo_blocked',
] as const;

export const SECURITY_SEVERITIES = [
  'info',
  'low',
  'medium',
  'high',
  'warning',
  'error',
  'critical',
] as const;

export const SECURITY_ALERT_CHANNELS = ['email', 'whatsapp', 'push'] as const;
export const SECURITY_ALERT_NOTIFICATION_STATUS = [
  'success',
  'failure',
  'provider_not_configured',
] as const;

export const securityAlertSchema = z
  .object({
    event_type: z.enum(SECURITY_EVENT_TYPES, { error: 'Invalid event_type' }),
    severity: z.enum(SECURITY_SEVERITIES, { error: 'Invalid severity' }),
    user_id: z.string().max(100).nullable().optional(),
    user_email: z.string().max(320).nullable().optional(),
    ip_address: z.string().max(100).nullable().optional(),
    user_agent: z.string().max(1000).nullable().optional(),
    details: z.record(z.string(), z.unknown()).nullable().optional(),
    // Campos extras das duas trilhas com forma própria.
    channel: z.enum(SECURITY_ALERT_CHANNELS).optional(),
    status: z.enum(SECURITY_ALERT_NOTIFICATION_STATUS).optional(),
    machine_id: z.string().max(100).nullable().optional(),
    recipient: z.string().max(320).nullable().optional(),
    error_message: z.string().optional(),
    payload: z.record(z.string(), z.unknown()).nullable().optional(),
    country_code: z.string().min(1).max(10).optional(),
    country_name: z.string().max(120).nullable().optional(),
    action: z.string().min(1).max(60).optional(),
    request_path: z.string().max(500).nullable().optional(),
  })
  .superRefine((valor, ctx) => {
    // `invalid_type` e não `custom` de propósito: o campo realmente não veio, e
    // é esse code que `camposDeZod` converte em `required` ao olhar o corpo cru
    // — o cliente recebe "campo ausente", não "regra própria falhou".
    const exigir = (campo: 'channel' | 'status' | 'country_code' | 'action', mensagem: string) => {
      ctx.addIssue({ code: 'invalid_type', expected: 'string', path: [campo], message: mensagem });
    };
    if (valor.event_type === 'notification_test') {
      if (valor.channel === undefined) exigir('channel', 'Invalid channel or status');
      if (valor.status === undefined) exigir('status', 'Invalid channel or status');
    }
    if (valor.event_type === 'geo_blocked') {
      if (valor.country_code === undefined) exigir('country_code', 'Invalid geo event');
      if (valor.action === undefined) exigir('action', 'Invalid geo event');
    }
  });

export type SecurityAlertPayload = z.infer<typeof securityAlertSchema>;

/**
 * Mensagem que a v1 do `security-alert` devolvia para cada campo: era um `if`
 * por campo, cada um com o seu texto. A ordem segue a do handler antigo
 * (event_type, severity, depois os condicionais).
 */
export function mensagemLegadaSecurityAlert(campos: readonly CampoInvalido[]): string {
  const nomes = new Set(campos.map((c) => c.field));
  if (nomes.has('event_type')) return 'Invalid event_type';
  if (nomes.has('severity')) return 'Invalid severity';
  if (nomes.has('channel') || nomes.has('status')) return 'Invalid channel or status';
  if (nomes.has('country_code') || nomes.has('action')) return 'Invalid geo event';
  return 'Invalid request body';
}

/**
 * `send-email-report`. Regex de data, e-mail e UUID eram locais do handler; o
 * teto de 25 destinatários CONTINUA no handler porque só vale fora do cron
 * (`!isCron`), e isso não está no corpo.
 */
export const REPORT_TYPES = ['daily', 'weekly', 'monthly', 'custom'] as const;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.Z+-]+)?$/;
const EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_V_QUALQUER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const sendEmailReportSchema = z
  .object({
    report_type: z.enum(REPORT_TYPES, { error: 'Invalid report_type' }),
    recipients: z
      .array(z.string().regex(EMAIL_SIMPLES, 'Informe ao menos um destinatário com e-mail válido'))
      .min(1, 'Informe ao menos um destinatário com e-mail válido'),
    start_date: z.string().regex(DATA_ISO, 'start_date must be a valid ISO date string'),
    end_date: z.string().regex(DATA_ISO, 'end_date must be a valid ISO date string'),
    include_charts: z.boolean().optional(),
    include_details: z.boolean().optional(),
    technique_ids: z
      .array(z.string().regex(UUID_V_QUALQUER, 'technique_ids must be an array of UUIDs'))
      .optional(),
    machine_ids: z
      .array(z.string().regex(UUID_V_QUALQUER, 'machine_ids must be an array of UUIDs'))
      .optional(),
  })
  .refine((v) => new Date(v.start_date) <= new Date(v.end_date), {
    path: ['end_date'],
    message: 'start_date must not be after end_date',
  });

export type SendEmailReportPayload = z.infer<typeof sendEmailReportSchema>;

/** Mensagem da v1 do `send-email-report`, na ordem dos `if` que ela substituiu. */
export function mensagemLegadaSendEmailReport(campos: readonly CampoInvalido[]): string {
  const nomes = new Set(campos.map((c) => c.field));
  if (nomes.has('report_type')) return 'Invalid report_type';
  if ([...nomes].some((n) => n === 'recipients' || n.startsWith('recipients['))) {
    return 'Informe ao menos um destinatário com e-mail válido';
  }
  if (nomes.has('start_date')) return 'start_date must be a valid ISO date string';
  if (nomes.has('end_date')) {
    // O `.refine` de intervalo aponta para `end_date` com code `custom`; a
    // regex de formato aponta para o mesmo campo com outro code.
    return campos.some((c) => c.field === 'end_date' && c.code === 'custom')
      ? 'start_date must not be after end_date'
      : 'end_date must be a valid ISO date string';
  }
  if ([...nomes].some((n) => n.startsWith('technique_ids'))) {
    return 'technique_ids must be an array of UUIDs';
  }
  if ([...nomes].some((n) => n.startsWith('machine_ids'))) {
    return 'machine_ids must be an array of UUIDs';
  }
  return 'Invalid request body';
}

/**
 * `tpm-notifications` (cron-only). Sem schema, `req.json().catch(() => ({}))`
 * transformava corpo ilegível em `{}` e a chamada rodava a fila inteira como se
 * fosse o cron — um teste com JSON torto virava processamento de produção.
 */
export const TPM_NOTIFICATION_ACTIONS = ['run', 'test'] as const;

export const tpmNotificationsSchema = z.object({
  action: z.enum(TPM_NOTIFICATION_ACTIONS).default('run'),
  recipient: z.string().regex(EMAIL_SIMPLES, 'recipient inválido').max(320).nullable().optional(),
  machine_id: z.string().max(100).nullable().optional(),
});

export type TpmNotificationsPayload = z.infer<typeof tpmNotificationsSchema>;

/**
 * `tpm-notification-test`. `recipient_ids` não era validado: um valor que não
 * fosse array quebrava o `.filter` e virava 500 em vez de 400.
 */
export const TPM_TEST_CHANNELS = ['email', 'whatsapp'] as const;

export const tpmNotificationTestSchema = z.object({
  channel: z.enum(TPM_TEST_CHANNELS, {
    error: `Canal de teste suportado: ${TPM_TEST_CHANNELS.join(', ')}.`,
  }),
  machine_id: z.string().max(100).nullable().optional(),
  recipient_ids: z.array(z.string().regex(UUID_V_QUALQUER, 'recipient_ids deve conter UUIDs')).max(500).optional(),
});

export type TpmNotificationTestPayload = z.infer<typeof tpmNotificationTestSchema>;

/**
 * `auth-hooks-password-verification`. O hook fazia `payload = bruto.user ?? bruto`
 * sem conferir nada: um corpo escalar (`"x"`, `42`) passava e o login era
 * liberado com 200 sem nenhum gate consultado. O contrato de resposta é o do
 * Supabase (texto puro em 400/401), por isso o handler NÃO usa `parseOrError` —
 * só este schema.
 */
export const authHookPasswordVerificationSchema = z.object({
  user_id: z.string().max(100).optional(),
  email: z.string().max(320).optional(),
  phone: z.string().max(40).optional(),
  ip_address: z.string().max(100).nullable().optional(),
});

export type AuthHookPasswordVerificationPayload = z.infer<typeof authHookPasswordVerificationSchema>;

/**
 * `image-optimizer` — os dois parâmetros de QUERY. O corpo é binário (os bytes
 * da imagem), então não há schema de corpo: o que faltava validar era isto, que
 * antes era clampado em silêncio por um `inteiroEntre` local.
 *
 * Vazio ou ausente cai no padrão (1920 / 82), que é o que o chamador que não
 * passa nada já recebia; valor que não é número inteiro na faixa é recusado.
 */
const INTEIRO_EM_TEXTO = /^\d+$/;

export const imageOptimizerQuerySchema = z.object({
  maxDimension: z
    .string()
    .regex(INTEIRO_EM_TEXTO, 'maxDimension precisa ser um número inteiro')
    .transform(Number)
    .refine((n) => n >= 320 && n <= 4096, 'maxDimension fora da faixa 320–4096')
    .optional()
    .default(1920),
  quality: z
    .string()
    .regex(INTEIRO_EM_TEXTO, 'quality precisa ser um número inteiro')
    .transform(Number)
    .refine((n) => n >= 1 && n <= 100, 'quality fora da faixa 1–100')
    .optional()
    .default(82),
});

export type ImageOptimizerQuery = z.infer<typeof imageOptimizerQuerySchema>;

/**
 * `csp-report` — relatório de violação de CSP que o navegador envia. O schema
 * morava no `index.ts`, que chama `Deno.serve` no topo do módulo e por isso não
 * podia ser importado em teste; aqui ele fica exercitável como os outros.
 *
 * Sem `passthrough` de propósito: campo não declarado é descartado, e o `raw`
 * que vai para o banco fica limitado ao que tem `max()` próprio.
 */
export const cspReportSchema = z.object({
  "csp-report": z.object({
    "document-uri": z.string().max(2048).optional(),
    referrer: z.string().max(2048).optional(),
    "violated-directive": z.string().max(512).optional(),
    "effective-directive": z.string().max(512).optional(),
    "original-policy": z.string().max(4096).optional(),
    "blocked-uri": z.union([z.string().max(2048), z.number()]).optional(),
    "source-file": z.string().max(2048).optional(),
    "line-number": z.number().optional(),
    "column-number": z.number().optional(),
    "status-code": z.number().optional(),
    disposition: z.enum(["enforce", "report", "reporting"]).optional(),
    "script-sample": z.string().max(1024).optional(),
  }),
});

export type CspReportPayload = z.infer<typeof cspReportSchema>;

/**
 * `technical-assistant` — o chat do assistente técnico.
 *
 * Os limites são os mesmos que o handler já aplicava à mão
 * (`technical-assistant/index.ts:429-431`): 40 mensagens, 8.000 caracteres por
 * mensagem e 20.000 no conhecimento extra. O que muda é a FORMA da recusa, que
 * agora sai no formato único com o campo apontado, e o fato de a regra virar
 * testável fora do handler.
 *
 * `role` é checado aqui de novo, embora `normalizarMensagens` já descarte o que
 * não é `user`/`assistant`: um corpo só com `role: "system"` passava pelos `if`
 * antigos e só era recusado depois, pela conferência de "ao menos um user".
 * Recusar no schema dá ao cliente o campo exato (`messages[0].role`).
 */
export const TECHNICAL_ASSISTANT_MAX_MESSAGES = 40;
export const TECHNICAL_ASSISTANT_MAX_MESSAGE_CHARS = 8000;
export const TECHNICAL_ASSISTANT_MAX_CUSTOM_KNOWLEDGE_CHARS = 20000;

export const technicalAssistantSchema = z
  .object({
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(TECHNICAL_ASSISTANT_MAX_MESSAGE_CHARS),
        }),
      )
      .min(1)
      .max(TECHNICAL_ASSISTANT_MAX_MESSAGES),
    customKnowledge: z.string().max(TECHNICAL_ASSISTANT_MAX_CUSTOM_KNOWLEDGE_CHARS).optional(),
    modo: z.enum(['diagnostico']).optional(),
  })
  .superRefine((valor, ctx) => {
    // Uma conversa só de `assistant` não é pergunta nenhuma: o modelo seria
    // chamado para continuar a própria fala. O handler já recusava isso, depois.
    // `length > 0`: com o array vazio o `min(1)` já falou, e um `custom` por
    // cima trocaria a mensagem da v1 ("non-empty array") pela de "ao menos um
    // user" — o cliente leria a causa errada.
    if (valor.messages.length > 0 && !valor.messages.some((m) => m.role === 'user')) {
      ctx.addIssue({
        code: 'custom',
        path: ['messages'],
        message: "'messages' must contain at least one user message",
      });
    }
  });

export type TechnicalAssistantPayload = z.infer<typeof technicalAssistantSchema>;

/** Mensagens da v1, campo a campo, como o handler as devolvia. */
export function mensagemLegadaTechnicalAssistant(campos: readonly CampoInvalido[]): string {
  const porCampo = (f: string) => campos.find((c) => c.field === f);
  const mensagens = porCampo('messages');
  if (mensagens) {
    if (mensagens.code === 'too_big') {
      return `'messages' must contain at most ${TECHNICAL_ASSISTANT_MAX_MESSAGES} entries`;
    }
    if (mensagens.code === 'custom') return "'messages' must contain at least one user message";
    return "'messages' must be a non-empty array";
  }
  if (campos.some((c) => c.field.startsWith('messages['))) {
    // Item com `content` grande demais ou `role` que o cliente não pode mandar.
    return campos.some((c) => c.code === 'too_big')
      ? `Each message must be at most ${TECHNICAL_ASSISTANT_MAX_MESSAGE_CHARS} characters`
      : "'messages' must be a non-empty array";
  }
  if (porCampo('customKnowledge')) {
    return `'customKnowledge' must be at most ${TECHNICAL_ASSISTANT_MAX_CUSTOM_KNOWLEDGE_CHARS} characters`;
  }
  return "'messages' must be a non-empty array";
}

// --- Helper de validação (antigo `_shared/validate.ts`) ------------------
// Fonte única de validação das Edge Functions: os schemas e o `parseOrError`
// vivem juntos para não haver dois módulos com a mesma responsabilidade.
//
// Uso:
//   const parsed = await parseOrError(schema, req, { corsHeaders, requestId });
//   if (parsed.response) return parsed.response;
//   const data = parsed.data;

//   const parsed = await parseOrError(schema, req, { corsHeaders, requestId });
//   if (parsed.response) return parsed.response;
//   const data = parsed.data;


export interface ParseContext {
  corsHeaders: Record<string, string>;
  requestId?: string;
  /**
   * Versão do contrato de erro. Ausente com um `Request` na entrada: lida do
   * `x-contract-version`/`?contract_version` do próprio pedido. Ausente sem
   * `Request`: v1, o legado (400 + `{error, details, requestId}`).
   */
  contractVersion?: ContractVersion;
  /**
   * Mensagem que a v1 devolve em `error`. Serve para um endpoint que já tinha
   * mensagem própria ("Tabela não permitida para exportação") continuar
   * devolvendo a mesma coisa ao migrar para o schema — a tela que mostra esse
   * texto não muda. Ausente: "Validation failed".
   *
   * Função quando o endpoint tinha uma mensagem DIFERENTE por campo
   * ("Invalid event_type", "Invalid severity"): recebe os campos inválidos na
   * ordem em que a v2 os devolve e escolhe o texto da v1.
   */
  mensagemLegada?: string | ((campos: readonly CampoInvalido[]) => string);
  /**
   * Mensagem devolvida quando o corpo nem é JSON válido. Ausente: "Invalid
   * JSON payload". Serve pelo mesmo motivo de `mensagemLegada`.
   */
  mensagemJsonInvalida?: string;
}

export type ParseResult<T> =
  | { data: T; response: null }
  | { data: null; response: Response };

async function readJson(req: Request): Promise<unknown | { __parseError: true }> {
  try {
    const text = await req.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return { __parseError: true };
  }
}

export async function parseOrError<S extends ZodTypeAny>(
  schema: S,
  input: Request | unknown,
  ctx: ParseContext,
): Promise<ParseResult<z.infer<S>>> {
  let raw: unknown = input;
  let contractVersion: ContractVersion | undefined = ctx.contractVersion;

  if (input instanceof Request) {
    if (contractVersion === undefined) {
      const resolucao = resolverVersaoDeContrato(input);
      if (resolucao.versao === null) {
        return {
          data: null,
          response: respostaDeVersaoNaoSuportada(resolucao.valorRecebido, ctx),
        };
      }
      contractVersion = resolucao.versao;
    }
    raw = await readJson(input);
    if (raw && typeof raw === "object" && "__parseError" in (raw as Record<string, unknown>)) {
      return {
        data: null,
        response: respostaDeJsonInvalido({ ...ctx, contractVersion }, ctx.mensagemJsonInvalida),
      };
    }
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    const campos = camposDeZod(result.error, raw);
    return {
      data: null,
      response: respostaDeContratoInvalido({
        campos,
        ctx: { ...ctx, contractVersion },
        // v1 continua devolvendo exatamente o que devolvia: "Validation failed"
        // (ou a mensagem própria do endpoint) e o `format()` do zod em `details`.
        mensagemLegada: typeof ctx.mensagemLegada === "function"
          ? ctx.mensagemLegada(campos)
          : ctx.mensagemLegada ?? "Validation failed",
        detailsLegado: result.error.format(),
      }),
    };
  }
  return { data: result.data, response: null };
}
