import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { usePackagingQuality } from './usePackagingQuality';

const { respostas, cortes } = vi.hoisted(() => ({
  respostas: {} as Record<string, { data: unknown; error: unknown }>,
  cortes: [] as string[],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      select: () => ({
        gte: (_coluna: string, desde: string) => {
          cortes.push(desde);
          return Promise.resolve(respostas[tabela]);
        },
      }),
    }),
  },
}));

const tarefa = (over: Record<string, unknown>) => ({
  id: 't',
  status: 'ready_to_ship',
  received_quantity: 100,
  approved_quantity: 90,
  rejected_quantity: 10,
  completed_at: null,
  created_at: '2026-03-10T10:00:00Z',
  ...over,
});

const defeito = (defect_type: string, quantity: number, decision: string, severity = 'minor') => ({
  id: defect_type + quantity,
  defect_type,
  severity,
  decision,
  quantity,
  created_at: '2026-03-10T10:00:00Z',
});

function renderizar(dias?: number) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => usePackagingQuality(dias), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

describe('usePackagingQuality', () => {
  beforeEach(() => {
    cortes.length = 0;
    respostas.packaging_tasks = { data: [], error: null };
    respostas.packaging_defects = { data: [], error: null };
  });

  it('soma totais, ordena o Pareto com acumulado e monta a série por dia', async () => {
    respostas.packaging_tasks = {
      data: [
        tarefa({ created_at: '2026-03-11T08:00:00Z', received_quantity: 50, approved_quantity: null, rejected_quantity: null, status: 'triage' }),
        tarefa({}),
      ],
      error: null,
    };
    respostas.packaging_defects = {
      data: [
        defeito('outro_tipo', 1, 'approve', 'critical'),
        defeito('scratch', 6, 'rework'),
        defeito('scratch', 3, 'discard'),
      ],
      error: null,
    };

    const { result } = renderizar(7);
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data).toMatchObject({
      totalReceived: 150,
      totalApproved: 90,
      totalRejected: 10,
      tasksCompleted: 1,
      reworkCount: 6,
      discardCount: 3,
      criticalCount: 1,
    });
    expect(result.current.data?.rejectionRate).toBeCloseTo(10 / 150);
    expect(result.current.data?.paretoDefects.map((d) => [d.type, d.count, d.cumulativePct])).toEqual([
      ['scratch', 9, 0.9],
      ['outro_tipo', 1, 1],
    ]);
    // Tipo sem rótulo cadastrado aparece com o próprio código.
    expect(result.current.data?.paretoDefects[1]?.label).toBe('outro_tipo');
    expect(result.current.data?.daily).toEqual([
      { date: '2026-03-10', received: 100, rejected: 10 },
      { date: '2026-03-11', received: 50, rejected: 0 },
    ]);
    const dias = (Date.now() - new Date(cortes[0] ?? '').getTime()) / 86_400_000;
    expect(dias).toBeCloseTo(7, 2);
  });

  it('sem tarefa nem defeito devolve zeros', async () => {
    const { result } = renderizar();
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data).toMatchObject({ totalReceived: 0, rejectionRate: 0, paretoDefects: [], daily: [] });
  });

  it.each(['packaging_tasks', 'packaging_defects'])('falha em %s vira erro, não zero', async (tabela) => {
    respostas[tabela] = { data: null, error: { message: 'negado' } };
    const { result } = renderizar();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
