import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useExecutiveDashboard, type DateRange } from './useExecutiveDashboard';

interface RespostaSupabase {
  data: unknown[] | null;
  error: { message: string } | null;
}

const mocks = vi.hoisted(() => ({ respostas: new Map<string, { data: unknown[] | null; error: { message: string } | null }>() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      const builder: Record<string, unknown> = {};
      for (const metodo of ['select', 'gte', 'lte', 'eq', 'in', 'order', 'range']) {
        builder[metodo] = () => builder;
      }
      builder.then = (resolver: (resposta: unknown) => unknown) =>
        Promise.resolve(mocks.respostas.get(tabela) ?? { data: [], error: null }).then(resolver);
      return builder;
    },
  },
}));

const periodo: DateRange = {
  start: new Date('2026-11-01T00:00:00.000Z'),
  end: new Date('2026-11-02T23:59:59.000Z'),
  label: 'Teste',
};

const job = (over: Record<string, unknown>) => ({
  id: 'job-1',
  status: 'finished',
  machine_id: 'maq-1',
  technique_id: null,
  operator_id: null,
  created_at: '2026-11-01T08:00:00.000Z',
  quantity: 100,
  produced_quantity: 100,
  lost_pieces: 0,
  estimated_duration: 0,
  actual_start_time: null,
  actual_end_time: null,
  ...over,
});

const manutencao = (over: Record<string, unknown>) => ({
  id: 'mr-1',
  machine_id: 'maq-1',
  status: 'completed',
  downtime_minutes: 0,
  created_at: '2026-11-01T08:00:00.000Z',
  ...over,
});

function definirRespostas(sobrescritas: Record<string, RespostaSupabase> = {}) {
  mocks.respostas.clear();
  const padrao: Record<string, RespostaSupabase> = {
    jobs: {
      data: [
        job({ id: 'job-1', actual_start_time: '2026-11-01T08:00:00.000Z', actual_end_time: '2026-11-01T09:30:00.000Z' }),
        job({ id: 'job-2', actual_start_time: '2026-11-01T10:00:00.000Z', actual_end_time: '2026-11-01T10:30:00.000Z' }),
      ],
      error: null,
    },
    machines: { data: [{ id: 'maq-1', name: 'Máquina 1', code: 'M1', is_active: true }], error: null },
    techniques: { data: [], error: null },
    maintenance_records: {
      data: [
        manutencao({ id: 'mr-1', status: 'completed', downtime_minutes: 30 }),
        manutencao({ id: 'mr-2', status: 'approved', downtime_minutes: 90 }),
        manutencao({ id: 'mr-3', status: 'in_progress', downtime_minutes: null }),
        manutencao({ id: 'mr-4', status: 'cancelled', downtime_minutes: 500 }),
      ],
      error: null,
    },
    machine_health_metrics: { data: [], error: null },
    profiles: { data: [], error: null },
  };
  for (const [tabela, resposta] of Object.entries({ ...padrao, ...sobrescritas })) {
    mocks.respostas.set(tabela, resposta);
  }
}

function wrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useExecutiveDashboard — KPIs de manutenção e ciclo', () => {
  beforeEach(() => {
    definirRespostas();
  });

  it('agrega manutenções concluídas, pendentes e downtime dos registros carregados', async () => {
    const { result } = renderHook(() => useExecutiveDashboard(periodo), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.data).toBeDefined());

    // `completed` + `approved`; `cancelled` fica fora dos dois lados.
    expect(result.current.data?.maintenanceCompleted).toBe(2);
    expect(result.current.data?.maintenancePending).toBe(1);
    // Média de 30 e 90; os 500 minutos da cancelada não entram.
    expect(result.current.data?.averageDowntime).toBe(60);
  });

  it('calcula o ciclo médio pelos tempos reais dos jobs concluídos', async () => {
    const { result } = renderHook(() => useExecutiveDashboard(periodo), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.data).toBeDefined());

    // 90 min e 30 min.
    expect(result.current.data?.averageCycleTime).toBe(60);
  });

  it('zera os agregados sem mentir quando não há registro no período', async () => {
    definirRespostas({ maintenance_records: { data: [], error: null }, jobs: { data: [], error: null } });

    const { result } = renderHook(() => useExecutiveDashboard(periodo), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data?.maintenanceCompleted).toBe(0);
    expect(result.current.data?.averageDowntime).toBe(0);
    expect(result.current.data?.averageCycleTime).toBe(0);
  });

  it('expõe erro quando a consulta de máquinas falha, em vez de mostrar zero máquinas', async () => {
    definirRespostas({ machines: { data: null, error: { message: 'permissão negada' } } });

    const { result } = renderHook(() => useExecutiveDashboard(periodo), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.data).toBeUndefined();
    expect((result.current.error as Error).message).toContain('Falha ao carregar máquinas');
  });

  it('expõe erro quando a leitura de manutenções falha, em vez de zerar os KPIs', async () => {
    definirRespostas({ maintenance_records: { data: null, error: { message: 'permissão negada' } } });

    const { result } = renderHook(() => useExecutiveDashboard(periodo), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.data).toBeUndefined();
    expect((result.current.error as Error).message).toContain('permissão negada');
  });

  it('expõe erro quando a consulta de operadores falha', async () => {
    definirRespostas({ profiles: { data: null, error: { message: 'timeout' } } });

    const { result } = renderHook(() => useExecutiveDashboard(periodo), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect((result.current.error as Error).message).toContain('Falha ao carregar operadores');
  });
});
