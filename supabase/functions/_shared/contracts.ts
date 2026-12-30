import { z } from "npm:zod@4.6.7";
import {
  camposDeZod,
  resolverVersaoDeContrato,
  respostaDeContratoInvalido,
} from "./contractError.ts";

// --- Shared Types ---
export const ErrorResponseSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
  details: z.any().optional(),
});

// --- Webhook Contracts ---
export const WebhookSourceSchema = z.enum(["stripe", "external_system"]);

export const WebhookPayloadSchema = z.object({
  source: WebhookSourceSchema,
  event: z.string(),
  data: z.record(z.string(), z.any()),
  timestamp: z.string().datetime().optional(),
});

export const WebhookResponseSchema = z.object({
  processed: z.boolean(),
  source: WebhookSourceSchema.optional(),
  event: z.string().optional(),
  timestamp: z.string().datetime(),
  details: z.any().optional(),
});

// --- ERP API Contracts ---

// Jobs
// A.13.71: sem teto, um `notes` de 1 MB ou um `client` de 50 mil caracteres
// atravessava a validacao e so morria no banco (ou entrava). Limites batem com
// o tamanho das colunas em `jobs` e cabem numa OS real.
export const ERP_TEXTO_CURTO = 120;
export const ERP_TEXTO_LONGO = 2000;
export const ERP_OBSERVACAO_MAX = 5000;

/** A.13.72: `YYYY-MM-DD` que existe de fato — `2026-02-31` casa com a regex. */
export const dataIsoSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve estar no formato YYYY-MM-DD")
  .refine((valor) => {
    const [ano, mes, dia] = valor.split("-").map(Number);
    const data = new Date(Date.UTC(ano, mes - 1, dia));
    return (
      data.getUTCFullYear() === ano &&
      data.getUTCMonth() === mes - 1 &&
      data.getUTCDate() === dia
    );
  }, "Data inexistente no calendario");

export const ERPJobRequestSchema = z.object({
  order_number: z.string().min(1).max(ERP_TEXTO_CURTO),
  client: z.string().min(1).max(ERP_TEXTO_LONGO),
  product: z.string().min(1).max(ERP_TEXTO_LONGO),
  quantity: z.number().positive().finite().max(1_000_000),
  // public.techniques.id e TEXT ("laser-co2", "silk-textile"), nao UUID.
  technique_id: z.string().min(1).max(ERP_TEXTO_CURTO),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  scheduled_date: dataIsoSchema.optional(),
  // Data-limite de despacho: dia em que a OS precisa sair para a expedicao.
  dispatch_deadline: dataIsoSchema.optional(),
  machine_id: z.string().uuid().optional(),
  notes: z.string().max(ERP_OBSERVACAO_MAX).optional(),
  // Chave de idempotencia do sistema de origem (ex.: id da OS no Promo Design).
  // Reenvio com a mesma external_ref devolve o job existente em vez de duplicar.
  external_ref: z.string().min(1).max(200).optional(),
});

export const ERPJobResponseSchema = z.object({
  id: z.string().uuid(),
  order_number: z.string(),
  client: z.string(),
  product: z.string(),
  quantity: z.number().nonnegative(),
  status: z.string(),
  created_at: z.string(),
});

/** A.13.72: status aceito por patch e por filtro de listagem — um enum so. */
export const ERP_JOB_STATUS = ["queue", "ready", "scheduled", "production", "finished", "paused", "cancelled", "delayed", "rework", "waiting_art", "waiting_material"] as const;

export const ERPJobPatchSchema = z.object({
  status: z.enum(ERP_JOB_STATUS).optional(),
  machine_id: z.string().uuid().optional(),
  scheduled_date: dataIsoSchema.optional(),
  dispatch_deadline: dataIsoSchema.optional(),
  notes: z.string().max(ERP_OBSERVACAO_MAX).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  produced_quantity: z.number().nonnegative().finite().max(1_000_000).optional(),
  lost_pieces: z.number().nonnegative().finite().max(1_000_000).optional(),
  // R1.2: o banco (trg_validate_job_cancel_reason) recusa status 'cancelled'
  // sem motivo; sem este campo o ERP nao tinha como informa-lo.
  cancel_reason: z.string().trim().max(2000).optional(),
}).strict();

// Production Lots
// `production_lots.product_name` e NOT NULL e sem default, e o schema descarta
// campo desconhecido: sem `product_name` aqui todo POST /lots era recusado pelo
// banco. `operator_id` saiu porque a tabela nao tem essa coluna — aceitar o
// campo so criava a impressao de que o lote guardaria o operador.
export const ERPLotRequestSchema = z.object({
  job_id: z.string().uuid(),
  lot_number: z.string().min(1).max(ERP_TEXTO_CURTO),
  quantity: z.number().positive().finite().max(1_000_000),
  product_name: z.string().min(1).max(ERP_TEXTO_LONGO).optional(),
  notes: z.string().max(ERP_OBSERVACAO_MAX).optional(),
});

// Pagination / List Response
export const ERPListResponseSchema = z.object({
  data: z.array(z.any()),
  total: z.number().nonnegative(),
  limit: z.number().positive(),
  offset: z.number().nonnegative(),
});

/**
 * Resposta de contrato inválido do `erp-api`, nas duas versões.
 *
 * A v2 (`422` no formato único) é o padrão, como no resto do projeto. A v1 —
 * `400` com `{error, message, details}`, byte a byte a de antes — sai para quem
 * mandar `x-contract-version: 1`, que é o caminho do ERP do cliente enquanto
 * ele não acompanha. A v2, pedida em `x-contract-version: 2` (ou `?contract_version=2`),
 * devolve o formato único: `422` com `{ok:false, error:{code,message,fields}}`.
 *
 * Devolve `null` quando a versão pedida não existe — aí o chamador responde
 * `respostaDeVersaoNaoSuportada`.
 */
export function respostaDeContratoErp(opts: {
  req: Request;
  /** O `error.format()` do zod, que a v1 já devolvia em `details`. */
  details: unknown;
  /** O `message` que a v1 já devolvia ("Invalid job data", ...). */
  message: string;
  issues: Parameters<typeof camposDeZod>[0];
  corpo: unknown;
  corsHeaders: Record<string, string>;
  requestId?: string;
}): { versaoInvalida: string } | { resposta: Response } | { versao1: true } {
  const resolucao = resolverVersaoDeContrato(opts.req);
  if (resolucao.versao === null) return { versaoInvalida: resolucao.valorRecebido };
  // Sem exceção: o `erp-api` segue o padrão do projeto (v2 = 422). O ERP do
  // cliente que ainda lê o `400` manda `x-contract-version: 1` e recebe a
  // resposta antiga byte a byte, com `Deprecation` e `Sunset` dizendo até
  // quando. Voltar atrás é trocar esta linha por `!resolucao.pedida ||`.
  if (resolucao.versao === 1) return { versao1: true };
  return {
    resposta: respostaDeContratoInvalido({
      campos: camposDeZod(opts.issues, opts.corpo),
      ctx: { corsHeaders: opts.corsHeaders, requestId: opts.requestId, contractVersion: 2 },
      mensagemLegada: opts.message,
      detailsLegado: opts.details,
    }),
  };
}

// --- Validation Helper ---
export async function validateContract<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): Promise<
  | { success: true; data: T }
  // `issues` vem junto para a v2 poder nomear cada campo; `details` continua
  // sendo o `format()` que a v1 devolve.
  | { success: false; error: string; details: any; issues: z.ZodError<T> }
> {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return {
    success: false,
    error: "Contract validation failed",
    details: result.error.format(),
    issues: result.error,
  };
}
