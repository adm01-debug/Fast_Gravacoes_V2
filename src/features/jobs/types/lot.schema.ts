import { z } from 'zod';

/**
 * A.2.63: o schema dizia `lots` / status `in_production|completed|...`. A tabela
 * real e `public.production_lots` (migration 20251220142015), cujo status nasce
 * `active` e o enum de inspecao e outro. Formulario validado por este schema
 * gravava em tabela inexistente.
 */
export const LOT_STATUSES = ['active', 'quarantine', 'consumed', 'expired'] as const;

export const lotSchema = z.object({
  id: z.string().uuid(),
  lot_number: z.string().min(1, 'Número do lote é obrigatório').max(100, 'Número do lote muito longo'),
  job_id: z.string().uuid('Job é obrigatório').nullable(),
  product_name: z.string().min(1, 'Produto é obrigatório').max(200, 'Nome do produto muito longo'),
  quantity: z.number({ error: 'Quantidade deve ser um número inteiro' }).int('Quantidade deve ser um número inteiro').positive('Quantidade deve ser positiva').max(1_000_000, 'Quantidade muito alta'),
  status: z.enum(LOT_STATUSES).default('active'),
  notes: z.string().max(2000, 'Observações muito longas').nullable().optional(),
});

export const lotFormSchema = lotSchema.omit({ id: true, status: true });

export type LotFormData = z.infer<typeof lotFormSchema>;
export type LotStatus = z.infer<typeof lotSchema>['status'];