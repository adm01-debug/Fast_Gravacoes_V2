import { describe, it, expect } from 'vitest';
import { montarAnaliseOEE } from './analiseOEE';

const base = {
  hasOEEData: true,
  overallOEE: 70,
  byStudio: [
    { studioName: 'Studio A', oee: 88 },
    { studioName: 'Studio B', oee: 52 },
    { studioName: 'Studio C', oee: 0 },
  ],
  byMaterial: [{ material: 'Tecido' }],
};

describe('montarAnaliseOEE (A.11.7)', () => {
  it('cita o Studio de menor OEE com producao, nao o primeiro da lista', () => {
    const texto = montarAnaliseOEE(base, 85);
    expect(texto).toContain('Studio B');
    expect(texto).not.toContain('Studio A');
  });

  it('usa a meta da empresa no texto e no calculo da diferenca', () => {
    const texto = montarAnaliseOEE(base, 92);
    expect(texto).toContain('meta de 92%');
    expect(texto).toContain('22.0%');
  });

  it('reconhece quando o OEE atinge a meta configurada', () => {
    expect(montarAnaliseOEE(base, 65)).toContain('atingiu a meta de 65%');
  });

  it('sem jobs finalizados explica o periodo vazio', () => {
    expect(montarAnaliseOEE({ ...base, hasOEEData: false }, 85)).toContain('Sem jobs finalizados');
  });
});
