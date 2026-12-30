import * as z from 'zod';

/**
 * AT.102 — esquema do "job rápido" (arrastar no calendário).
 *
 * Estava solto dentro da tela e aceitava qualquer texto: `quantity` era
 * `z.string().min(1)` e virava `parseInt` na hora do insert, então "abc"
 * chegava ao banco como NaN e o job era recusado depois do clique. Os tetos
 * acompanham o que a OS normal pede, para o erro aparecer no campo.
 */
export const quickJobSchema = z.object({
  order_number: z.string().trim().min(1, 'OS obrigatória').max(60, 'OS com mais de 60 caracteres'),
  client: z.string().trim().min(1, 'Cliente obrigatório').max(120, 'Cliente com mais de 120 caracteres'),
  product: z.string().trim().min(1, 'Produto obrigatório').max(120, 'Produto com mais de 120 caracteres'),
  quantity: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Quantidade deve ser um número inteiro')
    .refine((v) => Number(v) > 0, 'Quantidade deve ser maior que zero')
    .refine((v) => Number(v) <= 100_000, 'Quantidade acima do limite'),
  technique_id: z.string().min(1, 'Técnica obrigatória').max(64),
  machine_id: z.string().min(1, 'Máquina obrigatória').max(64),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Horário inválido').max(5),
  end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Horário inválido').max(5),
});

export type QuickJobFormValues = z.infer<typeof quickJobSchema>;