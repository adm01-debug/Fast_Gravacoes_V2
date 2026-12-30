import { z, ZodTypeAny } from "npm:zod@4.6.7";
import {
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
  email: z.string().email("E-mail inválido"),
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
   */
  mensagemLegada?: string;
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
      return { data: null, response: respostaDeJsonInvalido({ ...ctx, contractVersion }) };
    }
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    return {
      data: null,
      response: respostaDeContratoInvalido({
        campos: camposDeZod(result.error, raw),
        ctx: { ...ctx, contractVersion },
        // v1 continua devolvendo exatamente o que devolvia: "Validation failed"
        // (ou a mensagem própria do endpoint) e o `format()` do zod em `details`.
        mensagemLegada: ctx.mensagemLegada ?? "Validation failed",
        detailsLegado: result.error.format(),
      }),
    };
  }
  return { data: result.data, response: null };
}
