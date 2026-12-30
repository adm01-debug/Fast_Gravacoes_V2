import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// Registra a cadeia de chamadas da consulta para conferir filtro, ordem e faixa.
const calls: Array<[string, unknown[]]> = [];
type Resposta = { data: unknown[] | null; error: unknown; count: number | null };
let resposta: Resposta = { data: [], error: null, count: 0 };
// Quando definido, a resposta depende do offset pedido (fila que encolheu).
let responder: ((de: number) => Resposta) | null = null;

vi.mock('@/integrations/supabase/client', () => {
  const builder: Record<string, unknown> = {};
  for (const metodo of ['select', 'or', 'in', 'eq', 'lt', 'order', 'range']) {
    builder[metodo] = (...args: unknown[]) => {
      calls.push([metodo, args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown) => {
    const faixa = calls.filter(([m]) => m === 'range').at(-1)?.[1] as [number, number] | undefined;
    return resolve(responder ? responder(faixa?.[0] ?? 0) : resposta);
  };
  return { supabase: { from: () => builder } };
});

import { usePaginatedJobs, useQueueCounts } from './usePaginatedJobs';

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
    responder = null;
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

  it('pagina que ficou depois do fim volta para a ultima que existe', async () => {
    // 41 OS, pagina 3, a unica dela foi excluida: o banco devolve vazio com count 40.
    responder = (de) => ({ data: de < 40 ? [jobBase] : [], error: null, count: 40 });
    const { result } = renderHook(() => usePaginatedJobs({ page: 3 }), { wrapper });

    await waitFor(() => expect(result.current.options.page).toBe(2));
    await waitFor(() => expect(result.current.data).toHaveLength(1));
  });

  it('offset alem do total (416 PGRST103) recua ate achar linhas, sem virar erro', async () => {
    const foraDaFaixa = { code: 'PGRST103', message: 'Requested range not satisfiable' };
    responder = (de) =>
      de === 0 ? { data: [jobBase], error: null, count: 5 } : { data: null, error: foraDaFaixa, count: null };
    const { result } = renderHook(() => usePaginatedJobs({ page: 3 }), { wrapper });

    await waitFor(() => expect(result.current.options.page).toBe(1));
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.error).toBeNull();
  });

  it('outra falha numa pagina alem da primeira continua erro, sem trocar de pagina', async () => {
    resposta = { data: null, error: new Error('falhou'), count: null };
    const { result } = renderHook(() => usePaginatedJobs({ page: 3 }), { wrapper });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.options.page).toBe(3);
  });
});

describe('useQueueCounts (cartoes da fila contados no banco)', () => {
  beforeEach(() => {
    calls.length = 0;
    responder = null;
    resposta = { data: [], error: null, count: 3 };
  });

  it('conta urgentes, atrasados e parados sobre o mesmo recorte da tabela, sem trazer linhas', async () => {
    const { result } = renderHook(() => useQueueCounts('acme', { status: ['queue', 'ready'] }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ total: 3, urgent: 3, delayed: 3, stuck: 3 }));

    expect(calls.filter(([m]) => m === 'select')).toContainEqual(['select', ['id', { count: 'exact', head: true }]]);
    expect(calls.filter(([m]) => m === 'or')).toHaveLength(4);
    expect(calls.filter(([m]) => m === 'in')).toHaveLength(4);
    expect(calls).toContainEqual(['eq', ['priority', 'urgent']]);
    expect(calls).toContainEqual(['eq', ['status', 'delayed']]);
    expect(calls).toContainEqual(['eq', ['status', 'ready']]);
    expect(calls.find(([m]) => m === 'lt')?.[1]?.[0]).toBe('updated_at');
  });

  it('falha na contagem nao vira zero', async () => {
    resposta = { data: [], error: new Error('falhou'), count: 0 };
    const { result } = renderHook(() => useQueueCounts('', {}), { wrapper });
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.data).toBeUndefined();
  });
});
