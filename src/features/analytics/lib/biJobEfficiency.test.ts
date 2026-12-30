import { describe, expect, it } from 'vitest';
import { EFICIENCIA_NAO_MEDIDA, jobEfficiencyLabel } from './biJobEfficiency';

// Defeito da etapa 071: o BI injetava `efficiency: '95%'` em TODAS as OS, e esse
// array inteiro vai para o CSV exportado (useBIExport.ts:45,64-85). Logo, uma OS
// que perdeu metade da produção saía com os mesmos 95% de uma OS sem perda.
describe('rendimento por OS no BI (etapa 071)', () => {
  it('calcula a partir das peças produzidas e perdidas', () => {
    expect(jobEfficiencyLabel({ produced_quantity: 80, lost_pieces: 20 })).toBe('75.0%');
    expect(jobEfficiencyLabel({ produced_quantity: 200, lost_pieces: 0 })).toBe('100.0%');
  });

  it('dá valores diferentes para perdas diferentes', () => {
    const semPerda = jobEfficiencyLabel({ produced_quantity: 100, lost_pieces: 0 });
    const metadePerdida = jobEfficiencyLabel({ produced_quantity: 100, lost_pieces: 50 });
    expect(semPerda).not.toBe(metadePerdida);
  });

  it('nunca devolve um número fixo de exemplo', () => {
    const rotulos = [
      { produced_quantity: 100, lost_pieces: 5 },
      { produced_quantity: 40, lost_pieces: 2 },
      { produced_quantity: 1000, lost_pieces: 50 },
      { produced_quantity: 10, lost_pieces: 10 },
    ].map(jobEfficiencyLabel);
    // O valor plantado antes era '95%' (sem decimal) para toda OS.
    expect(rotulos).not.toContain('95%');
    expect(new Set(rotulos).size).toBeGreaterThan(1);
  });

  it('marca como não medido quando não há produção registrada', () => {
    expect(jobEfficiencyLabel({ produced_quantity: null, lost_pieces: 3 })).toBe(EFICIENCIA_NAO_MEDIDA);
    expect(jobEfficiencyLabel({ produced_quantity: 0, lost_pieces: 0 })).toBe(EFICIENCIA_NAO_MEDIDA);
    expect(jobEfficiencyLabel({})).toBe(EFICIENCIA_NAO_MEDIDA);
  });

  it('não devolve rendimento negativo quando a perda passa do produzido', () => {
    expect(jobEfficiencyLabel({ produced_quantity: 10, lost_pieces: 40 })).toBe('0.0%');
  });
});
