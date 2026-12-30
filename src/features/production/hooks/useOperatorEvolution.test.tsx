import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useOperatorEvolution } from './useOperatorEvolution';

const { banco } = vi.hoisted(() => ({
  banco: {
    tabelas: {} as Record<string, { data: unknown; error: unknown }>,
    paginas: [] as Array<{ data: unknown; error: unknown }>,
    rpc: vi.fn(),
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      const consulta: Record<string, unknown> = {};
      for (const metodo of ['select', 'eq', 'in']) consulta[metodo] = () => consulta;
      consulta.then = (ok: (v: unknown) => unknown, falha: (e: unknown) => unknown) =>
        Promise.resolve(banco.tabelas[tabela]).then(ok, falha);
      return consulta;
    },
    rpc: (nome: string, args: unknown) => {
      banco.rpc(nome, args);
      return Promise.resolve(banco.paginas.shift() ?? { data: [], error: null });
    },
  },
}));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'coord-1' } }) }));

const os = (over: Record<string, unknown>) => ({
  id: 'j1',
  machine_id: 'm1',
  operator_id: 'op-1',
  quantity: 100,
  produced_quantity: 90,
  lost_pieces: 10,
  estimated_duration: 60,
  actual_start_time: '2026-03-10T09:00:00',
  actual_end_time: '2026-03-10T10:00:00',
  ...over,
});

function renderizar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useOperatorEvolution(5), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

describe('useOperatorEvolution', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-12T12:00:00'));
    banco.rpc.mockClear();
    banco.paginas = [];
    banco.tabelas = {
      operator_machines: { data: [{ operator_id: 'op-2', machine_id: 'm1' }], error: null },
      user_roles: { data: [{ user_id: 'op-1' }, { user_id: 'op-2' }], error: null },
      profiles: { data: [{ id: 'op-1', full_name: 'Ana' }, { id: 'op-2', full_name: null }], error: null },
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('atribui a OS a quem a executou e só usa a máquina quando não há operador', async () => {
    banco.paginas = [{ data: [os({}), os({ id: 'j2', operator_id: null, lost_pieces: 0 })], error: null }];

    const { result } = renderizar();
    await waitFor(() => expect(result.current.evolutionData).toHaveLength(2));

    const [ana, semNome] = result.current.evolutionData;
    const diaAna = ana?.dailyData.find((d) => d.date === '2026-03-10');
    const diaSemNome = semNome?.dailyData.find((d) => d.date === '2026-03-10');
    expect(ana?.operatorName).toBe('Ana');
    expect(semNome?.operatorName).toBe('Sem nome');
    // A OS com operador não conta de novo para quem divide a máquina.
    expect(diaAna).toMatchObject({ jobsCompleted: 1, piecesProduced: 90, piecesLost: 10, lossRate: 10 });
    expect(diaAna?.efficiencyScore).toBeCloseTo(70); // perda 50*0,6 + tempo 100*0,4
    expect(diaSemNome).toMatchObject({ jobsCompleted: 1, piecesLost: 0, efficiencyScore: 100 });

    const geral = result.current.overallDailyData.find((d) => d.date === '2026-03-10');
    expect(geral).toMatchObject({ jobsCompleted: 2, piecesProduced: 180, piecesLost: 10, productionTimeMinutes: 120 });
    expect(geral?.efficiencyScore).toBeCloseTo(85);
    expect(result.current.overallDailyData.find((d) => d.date === '2026-03-11')?.jobsCompleted).toBe(0);
  });

  it('pagina a RPC até a última página incompleta', async () => {
    const cheia = Array.from({ length: 1000 }, (_, i) => os({ id: `j${i}`, produced_quantity: 1, lost_pieces: 0 }));
    banco.paginas = [
      { data: cheia, error: null },
      { data: [os({ id: 'ultima', produced_quantity: 1, lost_pieces: 0 })], error: null },
    ];

    const { result } = renderizar();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(result.current.evolutionData).toHaveLength(2));

    expect(banco.rpc.mock.calls.map(([, a]) => (a as { p_offset: number }).p_offset)).toEqual([0, 1000]);
    const total = result.current.evolutionData[0]?.dailyData.reduce((s, d) => s + d.jobsCompleted, 0);
    expect(total).toBe(1001);
  });

  it('sem operador cadastrado devolve listas vazias', async () => {
    banco.tabelas.user_roles = { data: [], error: null };

    const { result } = renderizar();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.evolutionData).toEqual([]);
    expect(result.current.overallDailyData).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('expõe o erro da leitura', async () => {
    banco.paginas = [{ data: null, error: { message: 'rpc negada' } }];

    const { result } = renderizar();
    await waitFor(() => expect(result.current.error).toEqual({ message: 'rpc negada' }));
    expect(result.current.evolutionData).toEqual([]);
  });
});
