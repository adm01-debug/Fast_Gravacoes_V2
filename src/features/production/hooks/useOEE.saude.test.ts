import { describe, it, expect } from 'vitest';
import { saudeDaMaquina, saudeDoEstudio, type LinhaSaudeMaquina } from './useOEE';

// A.4.52: o cartao de estudio repetia o OEE como se fosse saude da maquina.
// Agora a saude vem de machine_health_metrics (falhas corretivas, MTBF, MTTR).
function linha(over: Partial<LinhaSaudeMaquina> = {}): LinhaSaudeMaquina {
  return {
    machine_id: 'm1',
    period_start: '2026-12-01',
    period_end: '2026-12-31',
    calculated_at: '2026-12-20T10:00:00Z',
    maintenance_count: 1,
    corrective_maintenance_count: 0,
    avg_time_between_failures: null,
    avg_repair_time: null,
    ...over,
  };
}

describe('saudeDaMaquina (A.4.52)', () => {
  it('maquina sem falha corretiva e saudavel (100)', () => {
    expect(saudeDaMaquina({ falhasCorretivas: 0, mttrHoras: null })).toBe(100);
  });

  it('cada falha corretiva custa 15 pontos e cada hora de reparo custa 5', () => {
    expect(saudeDaMaquina({ falhasCorretivas: 1, mttrHoras: null })).toBe(85);
    expect(saudeDaMaquina({ falhasCorretivas: 2, mttrHoras: 3 })).toBe(55);
  });

  it('nao passa de 0', () => {
    expect(saudeDaMaquina({ falhasCorretivas: 10, mttrHoras: 30 })).toBe(0);
  });
});

describe('saudeDoEstudio (A.4.52)', () => {
  it('sem metricas devolve null (sem leitura de saude)', () => {
    expect(saudeDoEstudio([])).toBeNull();
  });

  it('consolida falhas, MTBF e MTTR do estudio e tira a media das maquinas', () => {
    const r = saudeDoEstudio([
      linha({ machine_id: 'm1', corrective_maintenance_count: 1, avg_time_between_failures: 12, avg_repair_time: 2, maintenance_count: 3 }),
      linha({ machine_id: 'm2', corrective_maintenance_count: 0, avg_time_between_failures: null, avg_repair_time: null, maintenance_count: 1 }),
    ]);
    expect(r).not.toBeNull();
    // m1 = 100 - 15 - 10 = 75; m2 = 100 -> media 87.5 -> 88
    expect(r?.score).toBe(88);
    expect(r?.metrics).toEqual({
      equipamentos: 2,
      falhasCorretivas: 1,
      mtbfHoras: 12,
      mttrHoras: 2,
      manutencoes: 4,
    });
  });
});
