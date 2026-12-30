import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { normalizarLimites, LIMITES_PADRAO } from '../useAlertLimits';
import { BUFFER_CRITICO_PADRAO } from '@/lib/bufferCritico';

const getConfig = vi.fn();
const updateConfig = vi.fn();

vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({ getConfig, updateConfig }),
}));

import { useAlertLimits } from '../useAlertLimits';

describe('normalizarLimites', () => {
  it('descarta valores nao numericos e aceita string numerica', () => {
    expect(normalizarLimites({ a: 10, b: '20', c: 'x', d: null })).toEqual({ a: 10, b: 20 });
  });

  it('devolve objeto vazio para nulo, array ou primitivo', () => {
    expect(normalizarLimites(null)).toEqual({});
    expect(normalizarLimites([1, 2])).toEqual({});
    expect(normalizarLimites('10')).toEqual({});
  });
});

describe('useAlertLimits', () => {
  beforeEach(() => {
    localStorage.clear();
    getConfig.mockReset();
    updateConfig.mockReset();
    getConfig.mockReturnValue(null);
  });

  it('usa os padroes quando nada esta salvo', () => {
    const { result } = renderHook(() => useAlertLimits());
    expect(result.current.limites.delayedJobMinutes).toBe(LIMITES_PADRAO.delayedJobMinutes);
    expect(result.current.entidades).toEqual({});
  });

  it('business_config prevalece sobre o localStorage legado', () => {
    localStorage.setItem('alert-thresholds', JSON.stringify({ delayedJobMinutes: 30, oeeWarning: 60 }));
    getConfig.mockImplementation((key: string) => (
      key === 'alert_thresholds' ? { delayedJobMinutes: 45 } : null
    ));
    const { result } = renderHook(() => useAlertLimits());
    expect(result.current.limites.delayedJobMinutes).toBe(45);
    expect(result.current.limites.oeeWarning).toBe(60);
  });

  it('salvarLimites mescla com o que ja existe em vez de sobrescrever', async () => {
    localStorage.setItem('alert-thresholds', JSON.stringify({ oeeCritical: 40 }));
    getConfig.mockImplementation((key: string) => (
      key === 'alert_thresholds' ? { delayedJobMinutes: 45 } : null
    ));
    const { result } = renderHook(() => useAlertLimits());
    await result.current.salvarLimites({ delayedJobMinutes: 90 });
    expect(updateConfig).toHaveBeenCalledWith({
      key: 'alert_thresholds',
      value: { oeeCritical: 40, delayedJobMinutes: 90 },
    });
  });

  it('limite por entidade e gravado e removido sem apagar os demais', async () => {
    getConfig.mockImplementation((key: string) => (
      key === 'entity_limits' ? { 'maquina-1': 120, 'tecnica-1': 240 } : null
    ));
    const { result } = renderHook(() => useAlertLimits());
    await result.current.salvarLimiteDeEntidade('maquina-2', 300);
    expect(updateConfig).toHaveBeenLastCalledWith({
      key: 'entity_limits',
      value: { 'maquina-1': 120, 'tecnica-1': 240, 'maquina-2': 300 },
    });
    await result.current.removerLimiteDeEntidade('maquina-1');
    expect(updateConfig).toHaveBeenLastCalledWith({
      key: 'entity_limits',
      value: { 'tecnica-1': 240 },
    });
  });

  it('restaurarPadroes regrava os padroes e zera os limites por entidade', async () => {
    const { result } = renderHook(() => useAlertLimits());
    await result.current.restaurarPadroes();
    expect(updateConfig).toHaveBeenCalledWith({ key: 'alert_thresholds', value: LIMITES_PADRAO });
    expect(updateConfig).toHaveBeenCalledWith({ key: 'entity_limits', value: {} });
  });

  // A.9.108: buffer critico tem chave propria em % e nao reaproveita minutos.
  it('expõe criticalBufferPercentage separado de bottleneckRiskMinutes', () => {
    const { result } = renderHook(() => useAlertLimits());
    expect(result.current.limites.criticalBufferPercentage).toBe(BUFFER_CRITICO_PADRAO);
    expect(result.current.limites.criticalBufferPercentage).not.toBe(result.current.limites.bottleneckRiskMinutes);
  });

  it('aceita o percentual configurado e resolve valor herdado em minutos na leitura do alerta', () => {
    getConfig.mockImplementation((key: string) => (
      key === 'alert_thresholds' ? { criticalBufferPercentage: 92 } : null
    ));
    const { result } = renderHook(() => useAlertLimits());
    expect(result.current.limites.criticalBufferPercentage).toBe(92);
  });
});
