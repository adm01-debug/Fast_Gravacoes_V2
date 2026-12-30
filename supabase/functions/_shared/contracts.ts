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
export const ERPJobRequestSchema = z.object({
  order_number: z.string().min(1),
  client: z.string().min(1),
  product: z.string().min(1),
  quantity: z.number().positive(),
  // public.techniques.id e TEXT ("laser-co2", "silk-textile"), nao UUID.
  technique_id: z.string().min(1),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  machine_id: z.string().uuid().optional(),
  notes: z.string().optional(),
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

export const ERPJobPatchSchema = z.object({
  status: z.enum(["queue", "ready", "scheduled", "production", "finished", "paused", "cancelled", "delayed", "rework"]).optional(),
  machine_id: z.string().uuid().optional(),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  produced_quantity: z.number().nonnegative().finite().optional(),
  lost_pieces: z.number().nonnegative().finite().optional(),
}).strict();

// Production Lots
// `production_lots.product_name` e NOT NULL e sem default, e o schema descarta
// campo desconhecido: sem `product_name` aqui todo POST /lots era recusado pelo
// banco. `operator_id` saiu porque a tabela nao tem essa coluna — aceitar o
// campo so criava a impressao de que o lote guardaria o operador.
export const ERPLotRequestSchema = z.object({
  job_id: z.string().uuid(),
  lot_number: z.string().min(1),
  quantity: z.number().positive(),
  product_name: z.string().min(1).optional(),
  notes: z.string().optional(),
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
