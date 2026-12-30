import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useKPIs } from './useKPIs';
import { formatDateOnly } from '@/lib/dateUtils';
import * as useSchedulingDataHook from '@/features/jobs';

vi.mock('@/features/jobs', async (importOriginal) => {
  const actual = await importOriginal() as Record<string, unknown>;
  return { ...actual, useSchedulingData: vi.fn() };
});

// useKPIs pulls in useABCCosts (custeio real de perdas) — precisa de QueryClientProvider
// e de um supabase mock encadeável genérico (não importa qual método fecha a chain).
function createQueryBuilder(): Record<string, unknown> {
  const builder: Record<string, unknown> = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    in: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    then: (resolve: (v: { data: unknown[]; error: null }) => void) => resolve({ data: [], error: null }),
  };
  return builder;
}

// useKPIs lê price_per_piece via useBusinessConfig (que depende de AuthProvider) —
// mock retorna sempre o default passado.
vi.mock('@/features/admin', async (importOriginal) => {
  const actual = await importOriginal() as Record<string, unknown>;
  return {
    ...actual,
    useBusinessConfig: vi.fn(() => ({
      getConfig: (_key: string, defaultValue: unknown) => defaultValue,
      configs: [],
      isLoading: false,
      updateConfig: vi.fn(),
      isUpdating: false,
    })),
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => createQueryBuilder()),
    // useTechniques (chamado por useABCCosts) também assina realtime.
    channel: vi.fn(() => {
      const ch = { on: vi.fn(() => ch), subscribe: vi.fn(() => ch) };
      return ch;
    }),
    removeChannel: vi.fn(),
  },
}));

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useKPIs', () => {
  it('should return null when data is loading', () => {
    (useSchedulingDataHook.useSchedulingData as any).mockReturnValue({
      jobs: null,
      techniques: null,
      machines: null,
      isLoading: true,
    });

    const { result } = renderHook(() => useKPIs(), { wrapper: createWrapper() });
    expect(result.current.data).toBeNull();
    expect(result.current.isLoading).toBe(true);
  });

  it('should calculate correct metrics when data is provided', () => {
    const now = new Date();
    const todayStr = formatDateOnly(now);
    const nowIso = now.toISOString();
    const mockJobs = [
      {
        id: '1',
        quantity: 100,
        produced_quantity: 90,
        lost_pieces: 10,
        status: 'finished',
        scheduled_date: todayStr,
        created_at: nowIso,
        estimated_duration: 60
      },
      {
        id: '2',
        quantity: 50,
        produced_quantity: 50,
        lost_pieces: 0,
        status: 'finished',
        scheduled_date: todayStr,
        created_at: nowIso,
        estimated_duration: 30
      },
      {
        id: '3',
        quantity: 200,
        status: 'production',
        scheduled_date: todayStr,
        created_at: nowIso,
        estimated_duration: 120
      },
    ];
    const mockTechniques = [{ id: 'tech1', name: 'Laser', color: '#ff0000' }];
    const mockMachines = [{ id: 'm1', name: 'Machine 1', technique_id: 'tech1' }];

    (useSchedulingDataHook.useSchedulingData as any).mockReturnValue({
      jobs: mockJobs,
      techniques: mockTechniques,
      machines: mockMachines,
      isLoading: false,
    });

    const { result } = renderHook(() => useKPIs('all'), { wrapper: createWrapper() });
    
    expect(result.current.data).not.toBeNull();
    if (result.current.data) {
      expect(result.current.data.totalJobs).toBe(3);
      expect(result.current.data.completedJobs).toBe(2);
      
      // Verification of Calculation Logic:
      // prodPcs = (produced_quantity ?? 0): 90 + 50 + 0 = 140
      //   (Job 3 has no produced_quantity → contributes 0, not planned 200)
      // lostPcs = lost_pieces: 10 + 0 + 0 = 10
      // lossRate = lostPcs / (prodPcs + lostPcs) = 10 / 150 = 6.67%
      expect(result.current.data.lossRate).toBeCloseTo(6.67, 1);
    }
  });


  it('etapa 193: periodJobs devolve as OS do periodo, nao uma lista vazia', () => {
    const hoje = formatDateOnly(new Date());
    const antigo = formatDateOnly(new Date(Date.now() - 120 * 24 * 60 * 60 * 1000));
    const jobs = [
      { id: 'a', quantity: 10, produced_quantity: 10, lost_pieces: 0, status: 'finished', scheduled_date: hoje, created_at: new Date().toISOString(), estimated_duration: 30 },
      { id: 'b', quantity: 20, produced_quantity: 20, lost_pieces: 0, status: 'finished', scheduled_date: antigo, created_at: new Date().toISOString(), estimated_duration: 30 },
    ];
    (useSchedulingDataHook.useSchedulingData as any).mockReturnValue({
      jobs, techniques: [], machines: [], isLoading: false, error: null,
    });

    const todas = renderHook(() => useKPIs('all'), { wrapper: createWrapper() });
    expect(todas.result.current.periodJobs.map((j) => j.id).sort()).toEqual(['a', 'b']);

    const doDia = renderHook(() => useKPIs('day'), { wrapper: createWrapper() });
    expect(doDia.result.current.periodJobs.map((j) => j.id)).toEqual(['a']);
  });

  it('etapa 266 nao regride: o erro de leitura continua exposto junto com periodJobs', () => {
    const falha = new Error('falha de leitura');
    (useSchedulingDataHook.useSchedulingData as any).mockReturnValue({
      jobs: null, techniques: null, machines: null, isLoading: false, error: falha,
    });

    const { result } = renderHook(() => useKPIs('all'), { wrapper: createWrapper() });
    expect(result.current.error).toBe(falha);
    expect(result.current.periodJobs).toEqual([]);
  });
});
