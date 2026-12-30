import { describe, it, expect } from 'vitest';
import {
  erroDeLimite,
  LIMITES_CONFIG as L,
  motivoSchema,
  precoPorPecaSchema,
  rateLimitSchema,
  regraEmbalagemSchema,
  tipoEmbalagemSchema,
  whatsappSchema,
} from './settingsLimits.schema';

const regra = {
  sla_triage_hours: 4,
  sla_packaging_hours: 8,
  sla_total_hours: 24,
  warning_threshold_pct: 75,
  package_types: ['caixa'],
  defect_reasons: ['other'],
};
const limite = { endpoint_pattern: '*', max_requests: 100, window_seconds: 60, block_duration_minutes: 15 };

describe('settingsLimits', () => {
  it.each([
    [motivoSchema, L.motivoMax],
    [whatsappSchema, L.whatsappMax],
    [tipoEmbalagemSchema, L.tipoEmbalagemMax],
  ])('texto aceita o teto e recusa um a mais', (schema, max) => {
    expect(erroDeLimite(schema, 'a'.repeat(max))).toBeNull();
    expect(erroDeLimite(schema, 'a'.repeat(max + 1))).toContain(String(max));
  });

  it('preço: maior que zero e até o teto', () => {
    expect(erroDeLimite(precoPorPecaSchema, L.precoMax)).toBeNull();
    expect(erroDeLimite(precoPorPecaSchema, L.precoMax + 1)).toContain('máximo');
    for (const invalido of [0, -1, NaN, Infinity]) {
      expect(erroDeLimite(precoPorPecaSchema, invalido)).toBe('Informe um preço maior que zero.');
    }
  });

  it('rate limit: cada campo tem o próprio teto', () => {
    expect(rateLimitSchema.safeParse(limite).success).toBe(true);
    for (const [campo, max] of [
      ['max_requests', L.requisicoesMax],
      ['window_seconds', L.janelaSegundosMax],
      ['block_duration_minutes', L.bloqueioMinutosMax],
    ] as const) {
      expect(rateLimitSchema.safeParse({ ...limite, [campo]: max }).success).toBe(true);
      expect(rateLimitSchema.safeParse({ ...limite, [campo]: max + 1 }).success).toBe(false);
      expect(rateLimitSchema.safeParse({ ...limite, [campo]: 0 }).success).toBe(false);
    }
    expect(rateLimitSchema.safeParse({ ...limite, endpoint_pattern: 'a'.repeat(L.endpointMax + 1) }).success).toBe(false);
  });

  it('regra de embalagem: prazos, alerta e listas', () => {
    expect(erroDeLimite(regraEmbalagemSchema, regra)).toBeNull();
    expect(erroDeLimite(regraEmbalagemSchema, { ...regra, sla_total_hours: 0 })).toBe('Os prazos devem ser maiores que zero.');
    expect(erroDeLimite(regraEmbalagemSchema, { ...regra, sla_total_hours: L.slaHorasMax + 1 })).toContain('720');
    expect(erroDeLimite(regraEmbalagemSchema, { ...regra, warning_threshold_pct: 100 })).toContain('entre 10% e 99%');
    expect(erroDeLimite(regraEmbalagemSchema, { ...regra, package_types: [] })).toContain('tipo de embalagem');
    expect(erroDeLimite(regraEmbalagemSchema, { ...regra, defect_reasons: [] })).toContain('motivo de defeito');
  });
});
