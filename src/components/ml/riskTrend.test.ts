import { describe, expect, it } from 'vitest';
import { calcularTendenciaRisco } from './riskTrend';
import type { MachinePrediction, PredictionHistory } from '@/features/analytics/hooks/useMLPredictions';

const agora = Date.parse('2026-12-06T12:00:00.000Z');
const pred = (risco: number) => ({ risk_score: risco }) as MachinePrediction;
const hist = (risco: number, criadoEm: string) =>
  ({ predicted_risk_score: risco, created_at: criadoEm }) as PredictionHistory;

describe('calcularTendenciaRisco (A.4.84)', () => {
  it('sem histórico não afirma tendência', () => {
    const r = calcularTendenciaRisco([pred(80)], [], agora);
    expect(r.direcao).toBe('sem-historico');
    expect(r.variacaoPontos).toBeNull();
  });

  it('histórico antigo (fora da janela de 24h) é ignorado', () => {
    const r = calcularTendenciaRisco([pred(80)], [hist(10, '2026-12-01T12:00:00.000Z')], agora);
    expect(r.direcao).toBe('sem-historico');
  });

  it('risco subiu em relação à última rodada', () => {
    const r = calcularTendenciaRisco(
      [pred(80), pred(70), pred(10), pred(10)],
      [hist(10, '2026-12-06T08:00:00.000Z'), hist(10, '2026-12-06T08:00:00.000Z'),
       hist(10, '2026-12-06T08:00:00.000Z'), hist(10, '2026-12-06T08:00:00.000Z')],
      agora,
    );
    expect(r.direcao).toBe('alta');
    expect(r.variacaoPontos).toBe(50);
  });

  it('risco caiu em relação à última rodada', () => {
    const r = calcularTendenciaRisco(
      [pred(10), pred(10)],
      [hist(90, '2026-12-06T08:00:00.000Z'), hist(90, '2026-12-06T08:00:00.000Z')],
      agora,
    );
    expect(r.direcao).toBe('queda');
    expect(r.variacaoPontos).toBe(-100);
  });

  it('variação abaixo de 1 ponto percentual é estável', () => {
    // 50% (1 de 2) agora contra 50% (2 de 4) na última rodada.
    const r = calcularTendenciaRisco(
      [pred(61), pred(10)],
      [hist(60, '2026-12-06T08:00:00.000Z'), hist(60, '2026-12-06T08:00:00.000Z'),
       hist(10, '2026-12-06T08:00:00.000Z'), hist(10, '2026-12-06T08:00:00.000Z')],
      agora,
    );
    expect(r.direcao).toBe('estavel');
    expect(r.variacaoPontos).toBe(0);
  });

  it('sem previsões atuais não inventa tendência', () => {
    const r = calcularTendenciaRisco([], [hist(90, '2026-12-06T08:00:00.000Z')], agora);
    expect(r.direcao).toBe('sem-historico');
  });
});
