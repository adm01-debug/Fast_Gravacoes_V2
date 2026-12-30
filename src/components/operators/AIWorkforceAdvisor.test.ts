import { describe, it, expect } from 'vitest';
import { buildWorkforceInsights } from './AIWorkforceAdvisor';
import type { OperatorProductivityMetrics } from '@/features/production/hooks/useOperatorProductivity';

function op(over: Partial<OperatorProductivityMetrics>): OperatorProductivityMetrics {
  return {
    operatorId: 'op-1',
    operatorName: 'Ana',
    avatarUrl: null,
    isActive: true,
    totalJobsCompleted: 0,
    totalJobsInProgress: 0,
    totalPiecesProduced: 0,
    totalPiecesLost: 0,
    lossRate: 0,
    totalProductionTimeMinutes: 0,
    averageJobDurationMinutes: 0,
    estimatedVsActualRatio: 1,
    efficiencyScore: 0,
    productionVelocity: 0,
    totalScans: 0,
    startActions: 0,
    finishActions: 0,
    pauseActions: 0,
    assignedMachines: 0,
    machineNames: [],
    ...over,
  };
}

describe('leitura da equipe (etapa 073)', () => {
  it('nao inventa leitura quando ninguem concluiu job no periodo', () => {
    expect(buildWorkforceInsights([op({ operatorName: 'Bruno' })], [])).toEqual([]);
  });

  it('aponta o operador abaixo do piso com o dado real do periodo', () => {
    const insights = buildWorkforceInsights(
      [op({ operatorName: 'Carla', totalJobsCompleted: 4, efficiencyScore: 38, operatorId: 'carla' })],
      [],
    );
    const alerta = insights.find((i) => i.type === 'warning');
    expect(alerta?.title).toContain('Carla');
    expect(alerta?.description).toContain('38.0%');
  });

  it('nao menciona operador que nao existe nos indicadores', () => {
    const insights = buildWorkforceInsights(
      [op({ operatorName: 'Davi', totalJobsCompleted: 2, efficiencyScore: 85 })],
      [],
    );
    const texto = insights.map((i) => `${i.title} ${i.description}`).join(' ');
    expect(texto).toContain('Davi');
    expect(texto).not.toMatch(/Ricardo Silva/);
  });

  it('calcula progresso da meta pela meta e pelo indicador, nao por constante', () => {
    const insights = buildWorkforceInsights(
      [op({ operatorName: 'Elis', operatorId: 'e-1', totalJobsCompleted: 2, efficiencyScore: 40 })],
      [{
        id: 'g1', operator_id: 'e-1', goal_type: 'jobs_completed', target_value: 10,
        period_start: '2026-12-01', period_end: '2026-12-31', created_by: null,
        created_at: '', updated_at: '',
      }],
    );
    const meta = insights.find((i) => i.title.includes('meta'));
    expect(meta?.description).toContain('20.0%');
  });
});
