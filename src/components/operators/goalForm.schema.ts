import { z } from 'zod';

export const PERIODO_INVALIDO = 'O fim do período não pode ser antes do início.';

const meta = z.object({
  goal_type: z.enum(['efficiency', 'jobs_completed', 'pieces_produced', 'loss_rate']),
  target_value: z.number().min(0),
  period_start: z.string().min(1, 'Informe o início do período.'),
  period_end: z.string().min(1, 'Informe o fim do período.'),
});

/** `operator_goals` recusa fim antes do início (constraint `valid_period`). */
const periodoEmOrdem = (v: { period_start: string; period_end: string }) => v.period_end >= v.period_start;
const erroDePeriodo = { message: PERIODO_INVALIDO, path: ['period_end'] };

export const editGoalSchema = meta.refine(periodoEmOrdem, erroDePeriodo);
export const createGoalSchema = meta
  .extend({ operator_id: z.string().min(1) })
  .refine(periodoEmOrdem, erroDePeriodo);
