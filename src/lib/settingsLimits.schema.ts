import { z } from 'zod';

/**
 * Tetos das telas de configuração (AT.102). As colunas são `text`, `integer` e
 * `numeric` sem limite no banco, então o teto vale aqui, antes de gravar.
 */
export const LIMITES_CONFIG = {
  motivoMax: 500,
  // Mesma faixa de `price_per_piece` no BusinessConfigCard.
  precoMax: 100_000,
  endpointMax: 200,
  requisicoesMax: 1_000_000,
  janelaSegundosMax: 86_400,
  bloqueioMinutosMax: 43_200,
  whatsappMax: 20,
  slaHorasMax: 720,
  alertaMinPct: 10,
  alertaMaxPct: 99,
  tipoEmbalagemMax: 50,
} as const;

const L = LIMITES_CONFIG;

/** Motivo livre (rejeição de reset de senha e regra de país). */
export const motivoSchema = z.string().max(L.motivoMax, `O motivo aceita até ${L.motivoMax} caracteres.`);

export const precoPorPecaSchema = z
  .number({ error: 'Informe um preço maior que zero.' })
  .positive('Informe um preço maior que zero.')
  .max(L.precoMax, `O preço máximo é R$ ${L.precoMax} por peça.`);

const inteiroAte = (max: number) =>
  z.number().int().min(1, 'O valor mínimo é 1.').max(max, `O valor máximo é ${max}.`);

export const rateLimitSchema = z.object({
  endpoint_pattern: z.string().max(L.endpointMax, `O padrão aceita até ${L.endpointMax} caracteres.`),
  max_requests: inteiroAte(L.requisicoesMax),
  window_seconds: inteiroAte(L.janelaSegundosMax),
  block_duration_minutes: inteiroAte(L.bloqueioMinutosMax),
});

export const whatsappSchema = z.string().max(L.whatsappMax, `O número aceita até ${L.whatsappMax} caracteres.`);

export const tipoEmbalagemSchema = z
  .string()
  .max(L.tipoEmbalagemMax, `O tipo de embalagem aceita até ${L.tipoEmbalagemMax} caracteres.`);

const prazoHoras = z
  .number({ error: 'Os prazos devem ser maiores que zero.' })
  .positive('Os prazos devem ser maiores que zero.')
  .max(L.slaHorasMax, `Cada prazo aceita até ${L.slaHorasMax} horas.`);

const MSG_ALERTA = `O alerta amarelo deve ficar entre ${L.alertaMinPct}% e ${L.alertaMaxPct}%.`;

export const regraEmbalagemSchema = z.object({
  sla_triage_hours: prazoHoras,
  sla_packaging_hours: prazoHoras,
  sla_total_hours: prazoHoras,
  warning_threshold_pct: z.number().min(L.alertaMinPct, MSG_ALERTA).max(L.alertaMaxPct, MSG_ALERTA),
  package_types: z.array(tipoEmbalagemSchema).min(1, 'Deixe pelo menos um tipo de embalagem na lista.'),
  defect_reasons: z.array(z.string()).min(1, 'Deixe pelo menos um motivo de defeito na lista.'),
});

/** Primeira mensagem de erro do valor, ou `null` quando ele passa. */
export const erroDeLimite = (schema: z.ZodTypeAny, valor: unknown): string | null => {
  const r = schema.safeParse(valor);
  return r.success ? null : r.error.issues[0].message;
};
