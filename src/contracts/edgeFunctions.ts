/**
 * Espelho, no cliente, dos corpos aceitos pelas Edge Functions que a tela chama.
 *
 * A fonte é `supabase/functions/_shared/validation.ts`. O front não a importa em
 * runtime porque ela usa o specifier `npm:` do Deno, que o Vite não resolve.
 * `src/test/contratosEdgeParidade.test.ts` compara os dois lados: mudou lá,
 * mude aqui.
 */
import { z } from 'zod';

/** Corpo recusado antes de sair do navegador; `message` é a primeira falha. */
export class CorpoInvalidoError extends Error {}

/**
 * Valida o corpo antes do `functions.invoke`. Não devolve o resultado do parse
 * de propósito: o que segue para a função é o corpo original.
 */
export function exigirContrato(schema: z.ZodType, corpo: unknown): void {
  const resultado = schema.safeParse(corpo);
  if (!resultado.success) throw new CorpoInvalidoError(resultado.error.issues[0].message);
}

/** `ml-predictions` */
export const mlPredictionPayloadSchema = z.object({
  action: z.enum(['batch_analyze', 'single_machine']).default('batch_analyze'),
  machine_id: z.string().uuid().optional(),
  machine_ids: z.array(z.string().uuid()).max(10).optional(),
});

/** `approve-password-reset` */
export const approvePasswordResetSchema = z.object({
  requestId: z.string().uuid('ID da solicitação inválido'),
  action: z.enum(['approve', 'reject']),
  rejectionReason: z.string().optional(),
  redirectUrl: z.string().url().optional(),
});

/** `update-operator` */
export const updateOperatorSchema = z.object({
  operator_id: z.string().uuid('ID do operador inválido'),
  full_name: z.string().trim().min(1, 'Nome é obrigatório').max(120, 'Nome muito longo'),
  phone: z.string().trim().max(30, 'Telefone muito longo').optional().nullable(),
});

/** `create-operator` */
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
