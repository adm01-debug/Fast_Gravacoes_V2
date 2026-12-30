import { z } from 'zod';

/** `numeric(10,2)` em `shipments`: acima disto o banco recusa a gravação. */
export const VALOR_MAXIMO = 99999999.99;
/** As colunas são `text` sem limite; o teto protege a tela e a impressão. */
export const LOGISTICS_LIMITS = { tracking: 100, destination: 255, providerName: 120, contact: 500 } as const;

const valor = z.string().refine(
  (v) => v.trim() === '' || (Number(v) >= 0 && Number(v) <= VALOR_MAXIMO),
  'Informe um valor entre 0 e 99.999.999,99.',
);

export const editShipmentSchema = z.object({
  provider_id: z.string(),
  tracking_code: z.string().max(LOGISTICS_LIMITS.tracking, 'Rastreio com no máximo 100 caracteres.'),
  destination: z.string().max(LOGISTICS_LIMITS.destination, 'Destino com no máximo 255 caracteres.'),
  status: z.enum(['pending', 'in_transit', 'delivered', 'returned', 'cancelled']),
  estimated_delivery: z.string(),
  freight_cost: valor,
  insurance_cost: valor,
  tax_cost: valor,
});

export type EditShipmentValues = z.infer<typeof editShipmentSchema>;

export const shippingProviderSchema = z.object({
  name: z
    .string()
    .max(LOGISTICS_LIMITS.providerName, 'Nome com no máximo 120 caracteres.')
    .refine((v) => v.trim().length > 0, 'Informe o nome da transportadora.'),
  contact_info: z.string().max(LOGISTICS_LIMITS.contact, 'Contato com no máximo 500 caracteres.'),
  is_active: z.boolean(),
  id_origem: z.string(),
});

export type ShippingProviderValues = z.infer<typeof shippingProviderSchema>;
