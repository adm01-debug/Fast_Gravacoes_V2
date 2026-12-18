import { z } from 'zod';

/**
 * `machines.technique_id` referencia `techniques.id`, e as duas colunas são TEXT
 * ('laser', 'serigrafia'...): exigir uuid reprovava toda máquina real. O padrão
 * de `code` é o que o cadastro já cobrava — é ele que identifica a máquina na OS
 * e no QR Code.
 */
export const machineSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2, 'Informe o nome da máquina (mínimo 2 letras).').max(100, 'Nome muito longo'),
  code: z
    .string()
    .regex(/^[A-Z0-9][A-Z0-9_-]{1,19}$/, 'Use de 2 a 20 caracteres: letras, números, hífen ou sublinhado.'),
  technique_id: z.string().min(1, 'Escolha a técnica que a máquina executa.'),
  is_active: z.boolean().default(true),
});

export const machineFormSchema = machineSchema.omit({ id: true });

export type MachineFormData = z.infer<typeof machineFormSchema>;
