import { z } from 'zod';

export const operatorSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres').max(100, 'Nome muito longo'),
  email: z.string().email('Email inválido').max(254, 'Email muito longo'),
  role: z.enum(['operator', 'coordinator', 'manager']),
  is_active: z.boolean().default(true),
  phone: z.string().regex(/^[\d\s\-()+]{0,20}$/, 'Telefone inválido').nullable().optional(),
  badge_number: z.string().max(20, 'Número de crachá muito longo').nullable().optional(),
});

/**
 * A tela de edição do operador mexe só em nome e telefone — o resto do cadastro
 * vem do convite. O telefone aqui é o formato brasileiro que a tela já cobrava;
 * a regra larga de `operatorSchema.phone` aceita número que ninguém consegue
 * discar. Vazio é permitido: o campo é opcional.
 */
export const operatorEditSchema = z.object({
  full_name: z
    .string()
    .min(1, 'Nome é obrigatório')
    .min(3, 'Nome deve ter pelo menos 3 caracteres')
    .max(100, 'Nome muito longo'),
  phone: z
    .string()
    .regex(/^(\(?[0-9]{2}\)?[\s.-]?[0-9]{4,5}[\s.-]?[0-9]{4})?$/, 'Formato inválido. Use: (11) 99999-9999'),
});

export const operatorFormSchema = operatorSchema.omit({ id: true });

export type OperatorEditData = z.infer<typeof operatorEditSchema>;
export type OperatorFormData = z.infer<typeof operatorFormSchema>;
export type Operator = z.infer<typeof operatorSchema>;
