import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { usePackagingThroughput } from './usePackagingThroughput';

const { banco } = vi.hoisted(() => ({
  banco: {
    tarefas: { data: [] as unknown, error: null as unknown },
    perfis: { data: [] as unknown, error: null as unknown },
    idsPedidos: [] as unknown[],
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      select: () =>
        tabela === 'profiles'
          ? {
              in: (_coluna: string, ids: string[]) => {
                banco.idsPedidos.push(ids);
                return Promise.resolve(banco.perfis);
              },
            }
          : { gte: () => ({ not: () => Promise.resolve(banco.tarefas) }) },
    }),
  },
}));

const tarefa = (assigned_to: string | null, over: Record<string, unknown> = {}) => ({
  id: 't',
  assigned_to,
  approved_quantity: 90,
  rejected_quantity: 10,
  started_at: '2026-03-10T10:00:00Z',
  completed_at: '2026-03-10T10:30:00Z',
  status: 'ready_to_ship',
  ...over,
});

function renderizar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => usePackagingThroughput(), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

describe('usePackagingThroughput', () => {
  beforeEach(() => {
    banco.tarefas = { data: [], error: null };
    banco.perfis = { data: [], error: null };
    banco.idsPedidos = [];
  });

  it('agrega por operador só o que está pronto, ignora ciclo absurdo e ordena por peças', async () => {
    banco.tarefas = {
      data: [
        tarefa('op-1'),
        tarefa('op-1', { completed_at: '2026-03-12T10:00:00Z' }), // mais de 24h: fora da média
        tarefa('op-2', { approved_quantity: 500, rejected_quantity: null, started_at: null }),
        tarefa('op-2', { status: 'packaging' }),
        tarefa(null),
      ],
      error: null,
    };
    banco.perfis = { data: [{ id: 'op-1', full_name: 'Ana' }, { id: 'op-2', full_name: null }], error: null };

    const { result } = renderizar();
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data).toEqual([
      {
        operatorId: 'op-2',
        operatorName: 'Operador',
        tasksCompleted: 1,
        piecesApproved: 500,
        piecesRejected: 0,
        avgCycleMinutes: null,
        rejectionRate: 0,
      },
      {
        operatorId: 'op-1',
        operatorName: 'Ana',
        tasksCompleted: 2,
        piecesApproved: 180,
        piecesRejected: 20,
        avgCycleMinutes: 30,
        rejectionRate: 0.1,
      },
    ]);
    expect(banco.idsPedidos).toEqual([['op-1', 'op-2']]);
  });

  it('sem tarefa não busca perfis', async () => {
    const { result } = renderizar();
    await waitFor(() => expect(result.current.data).toEqual([]));
    expect(banco.idsPedidos).toEqual([]);
  });

  it('falha nos nomes não derruba os números', async () => {
    banco.tarefas = { data: [tarefa('op-1')], error: null };
    banco.perfis = { data: null, error: { message: 'negado' } };

    const { result } = renderizar();
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.data?.[0]).toMatchObject({ operatorName: 'Operador', piecesApproved: 90 });
  });

  it('falha nas tarefas vira erro', async () => {
    banco.tarefas = { data: null, error: { message: 'negado' } };
    const { result } = renderizar();
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
