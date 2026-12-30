import { z } from 'zod';
import { JOB_STATUSES, type JobStatus as JobStatusCanonico } from '@/constants';

// AT.64: derivado da fonte única — status novo no banco entra aqui sozinho.
export const jobStatusSchema = z.enum(
  Object.values(JOB_STATUSES) as [JobStatusCanonico, ...JobStatusCanonico[]],
);
// AT.64: reexporta a união canônica em vez de inferir uma paralela.
export type { JobStatus } from '@/constants';

export const jobPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
export type JobPriority = z.infer<typeof jobPrioritySchema>;

// O tipo uuid do Postgres aceita qualquer hexadecimal, mas o .uuid() do Zod
// exige RFC-4122 (versão 1-8 e variante 8/9/a/b). O próprio supabase/seed.sql
// usa ids fora desse padrão (ex.: a1111111-1111-1111-1111-000000000001), então o
// check estrito reprovava linhas legítimas do banco.
const uuidDoBanco = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  'UUID inválido',
);

const jobCamposBase = z.object({
  id: uuidDoBanco,
  order_number: z.string().min(1, 'Número do pedido é obrigatório').max(100, 'Número do pedido muito longo'),
  client: z.string().min(1, 'Cliente é obrigatório').max(200, 'Nome do cliente muito longo'),
  product: z.string().min(1, 'Produto é obrigatório').max(200, 'Nome do produto muito longo'),
  quantity: z.number().int().positive('Quantidade deve ser positiva').max(1_000_000, 'Quantidade muito alta'),
  // public.techniques.id é TEXT no banco (ex.: 'bordado'), não UUID.
  technique_id: z.string().min(1, 'Técnica é obrigatória'),
  machine_id: uuidDoBanco.nullable().optional(),
  priority: jobPrioritySchema.catch('medium'),
  status: jobStatusSchema.catch('queue'),
  estimated_duration: z.number().positive().max(43_200, 'Duração estimada não pode exceder 30 dias').default(60),
  scheduled_date: z.string().nullable().optional(),
  // Data-limite de despacho (jobs.dispatch_deadline): dia em que a OS precisa
  // sair da gravação para a expedição. Opcional.
  dispatch_deadline: z.string().nullable().optional(),
  start_time: z.string().nullable().optional(),
  end_time: z.string().nullable().optional(),
  notes: z.string().max(2000, 'Observações muito longas').nullable().optional(),
  cancel_reason: z.string().max(2000, 'Motivo do cancelamento muito longo').nullable().optional(),
  gravure_color: z.string().max(50, 'Cor muito longa').nullable().optional(),
    // Precisam sobreviver ao safeParse do jobsService: o aviso de exclusao em massa
    // usa esses numeros para impedir apagar OS com producao registrada.
    produced_quantity: z.coerce.number().nullable().optional(),
    lost_pieces: z.coerce.number().nullable().optional(),
});

// .loose() apenas na schema de leitura: a consulta de jobs traz relacoes
// (machines, techniques) e timestamps fora do contrato deste schema; sem isso
// o safeParse os descartaria. O formulario segue descartando campos extras.
export const jobSchema = jobCamposBase.loose();

  export const jobFormSchema = jobCamposBase.omit({ id: true, status: true, produced_quantity: true, lost_pieces: true }).extend({
  quantity: z.coerce.number().int().positive('Quantidade deve ser positiva').max(1_000_000, 'Quantidade muito alta'),
  estimated_duration: z.coerce.number().positive('Duração estimada deve ser positiva').max(43_200, 'Duração estimada não pode exceder 30 dias').default(60),
});

  // Mesmo limite de `quantity`, para quem recebe o valor como texto (campo
  // `type="number"` do formulário). Exportado para que toda tela de OS use a
  // mesma regra: antes havia tres recortes divergentes (esta etapa 055).
  export const jobQuantityFromInput = z.string()
    .trim()
    .regex(/^\d+$/, 'Quantidade deve ser um número inteiro maior que zero')
    .refine((v) => Number(v) > 0, 'Quantidade deve ser maior que zero')
    .refine((v) => Number(v) <= 1_000_000, 'Quantidade muito alta');

  // Data vinda de `<input type="date">`: vazio (sem prazo) ou AAAA-MM-DD de um
  // dia que existe. O envio converte vazio em `null`.
  export const jobDateFromInput = z.string()
    .refine((v) => {
      if (v === '') return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
    }, 'Data inválida');

  // Formulario de OS (criacao): mesmos campos e mesmas regras de
  // `jobFormSchema`, com a quantidade vinda do campo de texto. `notes`,
  // `gravure_color` e `machine_id` sao `string` porque o formulario usa string
  // vazia; o envio converte vazio em `null`.
  export const jobFormFieldsSchema = jobFormSchema
    .omit({ quantity: true, notes: true, gravure_color: true, machine_id: true, dispatch_deadline: true })
    .extend({
      quantity: jobQuantityFromInput,
      dispatch_deadline: jobDateFromInput.default(''),
      notes: z.string().max(2000, 'Observações muito longas').default(''),
      gravure_color: z.string().max(50, 'Cor muito longa').default(''),
      machine_id: uuidDoBanco.or(z.literal('')).default(''),
    });

  // Edicao no detalhe: os mesmos campos do formulario, mas a quantidade ja
  // chega numero (vem da OS) e a maquina nao e editavel aqui.
  export const jobEditFieldsSchema = jobFormFieldsSchema
    .omit({ quantity: true, machine_id: true, start_time: true, end_time: true })
    .extend({
      quantity: z.number().int().positive('Quantidade deve ser positiva').max(1_000_000, 'Quantidade muito alta'),
    });

export type JobFormData = z.infer<typeof jobFormSchema>;
