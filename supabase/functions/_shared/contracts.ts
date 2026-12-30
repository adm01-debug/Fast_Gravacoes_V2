import { z } from "npm:zod@4.6.7";

// --- Shared Types ---
export const ErrorResponseSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
  details: z.any().optional(),
});

// --- Webhook Contracts ---
export const WebhookSourceSchema = z.enum(["bitrix24", "stripe", "external_system"]);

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

// --- Validation Helper ---
export async function validateContract<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): Promise<{ success: true; data: T } | { success: false; error: string; details: any }> {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return {
    success: false,
    error: "Contract validation failed",
    details: result.error.format(),
  };
}
