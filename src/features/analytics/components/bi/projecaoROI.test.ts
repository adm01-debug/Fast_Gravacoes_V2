import { describe, expect, it } from 'vitest';
import { calcularProjecaoROI, OEE_META_PADRAO, OEE_TETO } from './projecaoROI';

const metricas = { periodLostPieces: 100 };

// A.9.40: OEE do cartao de ROI tem de vir do OEE medido e a meta do business_config.
describe('calcularProjecaoROI', () => {
  it('usa o OEE medido, nao 100 menos a taxa de perda', () => {
    const r = calcularProjecaoROI(metricas, 2, 71.4, 85);
    expect(r.hasRealOEE).toBe(true);
    expect(r.currentOEE).toBe(71.4);
    expect(r.targetOEE).toBe(85);
    expect(r.metaOEE).toBe(85);
  });

  it('meta configurada substitui os 2 pontos fixos', () => {
    const r = calcularProjecaoROI(metricas, 2, 60, 92);
    expect(r.targetOEE).toBe(92);
  });

  it('sem meta salva cai em World Class', () => {
    expect(calcularProjecaoROI(metricas, 2, 60, undefined).metaOEE).toBe(OEE_META_PADRAO);
    expect(calcularProjecaoROI(metricas, 2, 60, 'abc').metaOEE).toBe(OEE_META_PADRAO);
    expect(calcularProjecaoROI(metricas, 2, 60, 0).metaOEE).toBe(OEE_META_PADRAO);
  });

  it('quando o OEE ja supera a meta o alvo nao regride', () => {
    const r = calcularProjecaoROI(metricas, 2, 90, 80);
    expect(r.targetOEE).toBeGreaterThanOrEqual(r.currentOEE);
    expect(r.targetOEE).toBeLessThanOrEqual(OEE_TETO);
  });

  it('sem OEE medido exibe a meta e sinaliza ausencia de OEE', () => {
    const r = calcularProjecaoROI(metricas, 2, null, 88);
    expect(r.hasRealOEE).toBe(false);
    expect(r.currentOEE).toBe(0);
    expect(r.targetOEE).toBe(88);
  });

  it('economia potencial e metade do custo da perda', () => {
    const r = calcularProjecaoROI(metricas, 3.5, 70, 85);
    expect(r.currentLossCost).toBe(350);
    expect(r.potentialSaving).toBe(175);
    expect(r.gainPercentage).toBe('50');
  });
});