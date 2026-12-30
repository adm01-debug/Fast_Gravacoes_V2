import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  lerLimitesDeAlerta,
  salvarLimitesDeAlerta,
  ALERT_THRESHOLDS_KEY,
} from './alertThresholds';

// A.3.16: salvar no painel do Kanban nao pode apagar os limites de Configuracoes.
describe('limites de alerta no localStorage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('mescla o patch com os limites ja configurados', () => {
    localStorage.setItem(
      ALERT_THRESHOLDS_KEY,
      JSON.stringify({
        lowBuffer: 30,
        oeeWarning: 70,
        energyPeakKw: 100,
        bottleneckRiskMinutes: 480,
      })
    );

    salvarLimitesDeAlerta({ bottleneckHigh: 600, bottleneckRiskMinutes: 300 });

    expect(lerLimitesDeAlerta()).toEqual({
      lowBuffer: 30,
      oeeWarning: 70,
      energyPeakKw: 100,
      bottleneckHigh: 600,
      bottleneckRiskMinutes: 300,
    });
  });

  it('grava do zero quando nao ha nada salvo nem valor corrompido', () => {
    localStorage.setItem(ALERT_THRESHOLDS_KEY, '{nao e json');
    salvarLimitesDeAlerta({ bottleneckHigh: 480 });
    expect(lerLimitesDeAlerta()).toEqual({ bottleneckHigh: 480 });
  });

  it('le objeto vazio quando a chave guarda um array', () => {
    localStorage.setItem(ALERT_THRESHOLDS_KEY, '[1,2,3]');
    expect(lerLimitesDeAlerta()).toEqual({});
  });
});
