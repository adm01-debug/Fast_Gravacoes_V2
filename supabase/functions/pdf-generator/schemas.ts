import { z } from "npm:zod@4.6.7";

/**
 * A.14.19: a edge aceitava `data: unknown` e passava direto para os geradores.
 * Cada tipo de relatório tem seu formato; o que chega errado vira campo vazio
 * silencioso no arquivo entregue ("N/A" ou undefined impresso). Os schemas usam
 * `.passthrough()` nos níveis aninhados de propósito: os geradores leem campos
 * opcionais (params, checklist, evidências) e recusar o relatório inteiro por
 * causa de um campo extra desconhecido pioraria o comportamento atual.
 */

const texto = z.union([z.string(), z.number()]).nullish();
const numero = z.union([z.number(), z.string(), z.null()]).optional();

export const jobReportSchema = z
  .object({
    id: texto,
    order_number: texto,
    client: texto,
    product: texto,
    status: texto,
    created_at: texto,
    quantity: numero,
    produced_quantity: numero,
    lost_pieces: numero,
    machine_name: texto,
    operator_name: texto,
  })
  .refine((d) => Boolean(d.order_number ?? d.id), {
    message: "job-report exige order_number ou id",
    path: ["order_number"],
  });

export const qualityReportSchema = z.object({
  period_start: texto,
  period_end: texto,
  order_number: texto,
  job_order_number: texto,
  total_produced: numero,
  total_lost: numero,
  quality_rate: numero,
  notes: texto,
  checklist: z
    .array(
      z
        .object({
          id: texto,
          description: texto,
          approved: z.boolean().optional(),
        })
        .passthrough(),
    )
    .optional(),
});

export const maintenanceReportSchema = z
  .object({
    execution: z
      .object({
        id: texto,
        started_at: texto,
        completed_at: texto,
        performed_by_name: texto,
        notes: texto,
        signature_url: texto,
        adjustment_parameters: z.record(z.string(), z.unknown()).nullish(),
        quality_checklist_results: z.array(z.record(z.string(), z.unknown())).nullish(),
      })
      .passthrough()
      .refine((e) => Boolean(e.id), {
        message: "maintenance-report exige execution.id",
        path: ["execution", "id"],
      }),
    machine: z.object({ name: texto, code: texto }).passthrough().nullish(),
    technical_sheet: z
      .object({
        setup_instructions: texto,
        techniques: z.object({ name: texto }).passthrough().nullish(),
        product_categories: z.object({ name: texto }).passthrough().nullish(),
        quality_checklist: z.array(z.record(z.string(), z.unknown())).nullish(),
      })
      .passthrough()
      .nullish(),
    supplies: z.array(z.object({ name: texto, quantity: numero }).passthrough()).nullish(),
    alerts: z
      .array(
        z
          .object({
            severity: texto,
            description: texto,
            actual_value: texto,
            expected_range: texto,
            evidence_urls: z.array(z.string()).nullish(),
          })
          .passthrough(),
      )
      .nullish(),
  })
  .passthrough();

export const reportBodySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("job-report"), data: jobReportSchema, options: z.unknown().optional() }),
  z.object({ type: z.literal("quality-report"), data: qualityReportSchema, options: z.unknown().optional() }),
  z.object({ type: z.literal("maintenance-report"), data: maintenanceReportSchema, options: z.unknown().optional() }),
]);
