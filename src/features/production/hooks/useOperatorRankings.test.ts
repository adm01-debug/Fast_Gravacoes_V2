import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { format, startOfWeek, endOfWeek, subWeeks } from 'date-fns';
import React from 'react';
import { useOperatorRankings } from './useOperatorRankings';

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'test-user' } }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

type Row = Record<string, string | number | null>;

const now = new Date();
const currentStart = startOfWeek(now, { weekStartsOn: 1 });
const currentEnd = endOfWeek(now, { weekStartsOn: 1 });
const previousStart = startOfWeek(subWeeks(now, 1), { weekStartsOn: 1 });
const previousEnd = endOfWeek(subWeeks(now, 1), { weekStartsOn: 1 });

function makeRow(operatorId: string, position: number, start: Date, end: Date): Row {
  return {
    operator_id: operatorId,
    position,
    ranking_type: 'weekly',
    period_start: format(start, 'yyyy-MM-dd'),
    period_end: format(end, 'yyyy-MM-dd'),
    total_points: 100 - position,
    total_produced: 50,
    efficiency_rate: 90,
    quality_rate: 95,
  };
}

// Duas semanas gravadas: a corrente (Ana, Bruno) e a anterior (Carlos, também 1º lugar).
const allRows: Row[] = [
  makeRow('op-ana', 1, currentStart, currentEnd),
  makeRow('op-bruno', 2, currentStart, currentEnd),
  makeRow('op-carlos', 1, previousStart, previousEnd),
];

const profiles = [
  { id: 'op-ana', full_name: 'Ana Lima', avatar_url: null },
  { id: 'op-bruno', full_name: 'Bruno Costa', avatar_url: null },
  { id: 'op-carlos', full_name: 'Carlos Dias', avatar_url: null },
];

/** Builder que aplica os filtros de verdade, como o PostgREST faria. */
function makeRankingsBuilder(rows: Row[], filters: Array<[string, string, string]>) {
  let filtered = [...rows];
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      filters.push(['eq', column, value]);
      filtered = filtered.filter(r => String(r[column]) === value);
      return builder;
    },
    gte: (column: string, value: string) => {
      filters.push(['gte', column, value]);
      filtered = filtered.filter(r => String(r[column]) >= value);
      return builder;
    },
    lte: (column: string, value: string) => {
      filters.push(['lte', column, value]);
      filtered = filtered.filter(r => String(r[column]) <= value);
      return builder;
    },
    order: () =>
      Promise.resolve({
        data: [...filtered].sort((a, b) => Number(a.position) - Number(b.position)),
        error: null,
      }),
  };
  return builder;
}

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

describe('useOperatorRankings', () => {
  let filters: Array<[string, string, string]>;

  beforeEach(async () => {
    vi.clearAllMocks();
    filters = [];
    const { supabase } = await import('@/integrations/supabase/client');
    (supabase.from as unknown as Mock).mockImplementation((table: string) => {
      if (table === 'operator_rankings') {
        return makeRankingsBuilder(allRows, filters);
      }
      return { select: () => Promise.resolve({ data: profiles, error: null }) };
    });
  });

  it('mostra só o período corrente, com um único 1º lugar', async () => {
    const { result } = renderHook(() => useOperatorRankings('weekly'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.rankings.length).toBeGreaterThan(0));

    expect(result.current.rankings).toHaveLength(2);
    expect(result.current.rankings.filter(r => r.position === 1)).toHaveLength(1);
    expect(result.current.rankings[0].operatorName).toBe('Ana Lima');
    expect(result.current.rankings.map(r => r.operatorId)).not.toContain('op-carlos');
  });

  it('filtra pela janela do período corrente e a expõe para a tela', async () => {
    const { result } = renderHook(() => useOperatorRankings('weekly'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(filters).toEqual(
      expect.arrayContaining([
        ['eq', 'ranking_type', 'weekly'],
        ['gte', 'period_start', format(currentStart, 'yyyy-MM-dd')],
        ['lte', 'period_end', format(currentEnd, 'yyyy-MM-dd')],
      ]),
    );
    expect(result.current.periodStart.toISOString()).toBe(currentStart.toISOString());
    expect(result.current.periodEnd.toISOString()).toBe(currentEnd.toISOString());
  });

  it('usa a janela do dia quando o ranking é diário', async () => {
    const { result } = renderHook(() => useOperatorRankings('daily'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Nenhuma linha do fixture é diária: lista vazia, sem herdar a semana.
    expect(result.current.rankings).toHaveLength(0);
    expect(filters).toEqual(expect.arrayContaining([['eq', 'ranking_type', 'daily']]));
  });

  it('sinaliza erro quando a leitura falha', async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    (supabase.from as unknown as Mock).mockImplementation((table: string) => {
      if (table === 'operator_rankings') {
        return {
          select: function () { return this; },
          eq: function () { return this; },
          gte: function () { return this; },
          lte: function () { return this; },
          order: () => Promise.resolve({ data: null, error: { message: 'falha' } }),
        };
      }
      return { select: () => Promise.resolve({ data: profiles, error: null }) };
    });

    const { result } = renderHook(() => useOperatorRankings('weekly'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.rankings).toHaveLength(0);
  });

  it('sinaliza erro quando a leitura dos perfis falha', async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    (supabase.from as unknown as Mock).mockImplementation((table: string) => {
      if (table === 'operator_rankings') {
        return makeRankingsBuilder(allRows, filters);
      }
      return { select: () => Promise.resolve({ data: null, error: { message: 'falha' } }) };
    });

    const { result } = renderHook(() => useOperatorRankings('weekly'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.rankings).toHaveLength(0);
  });
});
