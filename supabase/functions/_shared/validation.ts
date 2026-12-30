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
  // A.15.41: action=check aceita e-mail vazio como gate pre-OAuth (Google),
  // onde ainda nao existe e-mail — so IP, allowlist global e geo sao avaliados.
  // record_success/record_server_failure continuam exigindo e-mail valido.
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
        // e o `format()` do zod em `details`.
        mensagemLegada: "Validation failed",
        detailsLegado: result.error.format(),
      }),
    };
  }
  return { data: result.data, response: null };
}
