import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// Registra a cadeia de chamadas da consulta para conferir filtro, ordem e faixa.
const calls: Array<[string, unknown[]]> = [];
let resposta: { data: unknown[]; error: unknown; count: number } = { data: [], error: null, count: 0 };

vi.mock('@/integrations/supabase/client', () => {
  const builder: Record<string, unknown> = {};
  for (const metodo of ['select', 'or', 'in', 'eq', 'order', 'range']) {
    builder[metodo] = (...args: unknown[]) => {
      calls.push([metodo, args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown) => resolve(resposta);
  return { supabase: { from: () => builder } };
});

import { usePaginatedJobs } from './usePaginatedJobs';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

const jobBase = {
  id: '00000000-0000-4000-8000-000000000001',
  order_number: 'OS-1',
  client: 'Cliente',
  product: 'Caneta',
  quantity: 10,
  status: 'queue',
  priority: 'urgent',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

describe('usePaginatedJobs (fila paginada no servidor, etapa 180)', () => {
  beforeEach(() => {
    calls.length = 0;
    resposta = { data: [{ ...jobBase, priority_rank: 0 }], error: null, count: 41 };
  });

  it('ordena prioridade pela ordem de negocio (priority_rank) e desempata pela mais antiga', async () => {
    const { result } = renderHook(
      () => usePaginatedJobs({ sortBy: 'priority', sortOrder: 'asc', filters: { status: ['queue', 'ready'] } }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.data).toBeDefined());

    const ordens = calls.filter(([m]) => m === 'order').map(([, a]) => a);
    expect(ordens[0]).toEqual(['priority_rank', { ascending: true }]);
    expect(ordens[1]).toEqual(['created_at', { ascending: true }]);
    expect(calls).toContainEqual(['in', ['status', ['queue', 'ready']]]);
    expect(calls).toContainEqual(['range', [0, 19]]);
  });

  it('nao devolve a coluna gerada para a tela e usa o count exato do banco', async () => {
    const { result } = renderHook(() => usePaginatedJobs({ sortBy: 'priority' }), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data?.[0]).not.toHaveProperty('priority_rank');
    expect(result.current.totalCount).toBe(41);
    expect(result.current.totalPages).toBe(3);
  });

  it('outras colunas ordenam direto, sem priority_rank', async () => {
    const { result } = renderHook(() => usePaginatedJobs({ sortBy: 'scheduled_date', sortOrder: 'desc' }), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());

    const ordens = calls.filter(([m]) => m === 'order').map(([, a]) => a);
    expect(ordens).toEqual([['scheduled_date', { ascending: false }]]);
  });

  it('erro do banco vira erro do hook, nao lista vazia', async () => {
    resposta = { data: [], error: new Error('falhou'), count: 0 };
    const { result } = renderHook(() => usePaginatedJobs(), { wrapper });
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.data).toBeUndefined();
  });
});
