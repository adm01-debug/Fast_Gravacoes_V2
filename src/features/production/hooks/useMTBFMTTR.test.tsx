import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useMTBFMTTR } from './useMTBFMTTR';

const { respostas, tabelasLidas, canais, janela } = vi.hoisted(() => ({
  respostas: new Map<string, { data: unknown; error: unknown }>(),
  tabelasLidas: [] as string[],
  canais: [] as Array<() => void>,
  janela: { start: '08:00', end: '18:00' },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      tabelasLidas.push(tabela);
      const consulta: Record<string, unknown> = {};
      for (const metodo of ['select', 'gte', 'in', 'order', 'eq', 'range']) consulta[metodo] = () => consulta;
      consulta.then = (ok: (v: unknown) => unknown, falha: (e: unknown) => unknown) =>
        Promise.resolve(respostas.get(tabela)).then(ok, falha);
      return consulta;
    },
  },
}));

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: (_nome: string, _filtros: unknown, aoMudar: () => void) => {
    canais.push(aoMudar);
  },
}));

vi.mock('@/features/admin', () => ({
  useBusinessConfig: () => ({ getConfig: () => janela }),
}));

vi.mock('@/lib/queryConfig', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/queryConfig')>()),
  defaultQueryOptions: { retry: false },
}));

const maquina = (id: string) => ({ id, name: `Máquina ${id}`, code: id.toUpperCase(), technique_id: 't1' });

const registro = (over: Record<string, unknown>) => ({
  id: 'r1',
  machine_id: 'm1',
  maintenance_type_id: 'corrective',
  started_at: '2026-01-10T10:00:00Z',
  completed_at: null,
  downtime_minutes: 60,
  status: 'completed',
  ...over,
});

function renderizar(periodo: number) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useMTBFMTTR(periodo), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

describe('useMTBFMTTR', () => {
  beforeEach(() => {
    respostas.clear();
    tabelasLidas.length = 0;
    canais.length = 0;
  });

  it('calcula MTBF, MTTR e disponibilidade sobre a jornada configurada, só com corretivas', async () => {
    respostas.set('machines', { data: [maquina('m1'), maquina('m2')], error: null });
    respostas.set('maintenance_records', {
      data: [
        registro({}),
        registro({ id: 'r2', started_at: '2026-01-20T10:00:00Z', downtime_minutes: 120 }),
        registro({ id: 'r3', maintenance_type_id: 'preventive', downtime_minutes: 999 }),
      ],
      error: null,
    });

    const { result } = renderizar(10);
    await waitFor(() => expect(result.current.metrics).toHaveLength(2));

    // 10 dias x 10h = 100h; 3h paradas => 97h operando, 2 falhas.
    const [m1, m2] = result.current.metrics;
    expect(m1).toMatchObject({
      machineId: 'm1',
      totalFailures: 2,
      totalRepairTime: 180,
      mtbf: 48.5,
      mttr: 90,
      availability: 97,
      lastFailure: '2026-01-20T10:00:00Z',
      reliabilityScore: 'critical',
    });
    expect(m2).toMatchObject({ mtbf: null, mttr: null, availability: 100, reliabilityScore: 'moderate' });
    expect(result.current.summary).toMatchObject({
      averageMTBF: 48.5,
      averageMTTR: 90,
      averageAvailability: 97,
      totalFailures: 2,
      machinesWithData: 1,
    });
    expect(result.current.summary.criticalMachines.map((m) => m.machineId)).toEqual(['m1']);
  });

  it('sem máquinas devolve resumo vazio, sem dividir por zero', async () => {
    respostas.set('machines', { data: [], error: null });
    respostas.set('maintenance_records', { data: [], error: null });

    const { result } = renderizar(90);
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.metrics).toEqual([]);
    expect(result.current.summary).toEqual({
      averageMTBF: null,
      averageMTTR: null,
      averageAvailability: 100,
      totalFailures: 0,
      machinesWithData: 0,
      criticalMachines: [],
    });
  });

  it('falha na leitura dos registros não inventa métrica', async () => {
    respostas.set('machines', { data: [maquina('m1')], error: null });
    respostas.set('maintenance_records', { data: null, error: { code: '42501', message: 'negado' } });

    const { result } = renderizar(90);
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.metrics).toEqual([]);
  });

  it('mudança em tempo real relê os registros de manutenção', async () => {
    respostas.set('machines', { data: [maquina('m1')], error: null });
    respostas.set('maintenance_records', { data: [], error: null });

    const { result } = renderizar(90);
    await waitFor(() => expect(result.current.metrics).toHaveLength(1));
    expect(result.current.metrics[0]?.totalFailures).toBe(0);

    respostas.set('maintenance_records', { data: [registro({})], error: null });
    act(() => canais.at(-1)?.());

    await waitFor(() => expect(result.current.metrics[0]?.totalFailures).toBe(1));
    expect(tabelasLidas.filter((t) => t === 'maintenance_records')).toHaveLength(2);
  });
});
