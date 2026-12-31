import { describe, it, expect } from 'vitest';
import { montarAlertaDeTecnica, montarAnaliseOEE } from './analiseOEE';

const base = {
  hasOEEData: true,
  overallOEE: 70,
  byStudio: [
    { studioName: 'Studio A', oee: 88 },
    { studioName: 'Studio B', oee: 52 },
    { studioName: 'Studio C', oee: 0 },
  ],
  byMaterial: [
    { material: 'Tecido', oee: 80 },
    { material: 'Metal', oee: 41 },
    { material: 'Vidro', oee: 0 },
  ],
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

  it('cita o material de menor OEE com producao, nao o primeiro da lista', () => {
    expect(montarAnaliseOEE(base, 85)).toContain('performance com Metal');
  });
});

describe('montarAlertaDeTecnica (A.11.7)', () => {
  it('cita a tecnica de menor performance e ignora a que nao produziu', () => {
    const texto = montarAlertaDeTecnica([
      { techniqueName: 'Bordado', averagePerformance: 90 },
      { techniqueName: 'Laser', averagePerformance: 61.4 },
      { techniqueName: 'Tampografia', averagePerformance: 0 },
    ]);
    expect(texto).toBe('A técnica Laser tem a menor performance (61.4%).');
  });

  it('sem producao nao acusa nenhuma tecnica', () => {
    expect(montarAlertaDeTecnica([])).toContain('Nenhuma técnica');
  });
});
