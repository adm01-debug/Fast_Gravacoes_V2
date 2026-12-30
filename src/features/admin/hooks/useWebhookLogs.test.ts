import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useWebhookLogs } from './useWebhookLogs';

const mocks = vi.hoisted(() => ({
  estado: {
    linhas: [] as Array<Record<string, unknown>>,
    total: 0,
    erro: null as { message: string } | null,
    fontes: [] as Array<{ source: string }>,
  },
  chamadas: {
    tabelas: [] as string[],
    filtros: [] as Array<[string, string, unknown]>,
    ranges: [] as Array<[number, number]>,
  },
  rbac: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => {
  const criarBuilder = () => {
    const builder: Record<string, unknown> = {};
    const registrarFiltro = (nome: string) => (coluna: string, valor: unknown) => {
      mocks.chamadas.filtros.push([nome, coluna, valor]);
      return builder;
    };
    builder.eq = registrarFiltro('eq');
    builder.gte = registrarFiltro('gte');
    builder.lte = registrarFiltro('lte');
    builder.order = () => builder;
    // A consulta paginada termina em .range; a de fontes, em .limit.
    builder.range = (inicio: number, fim: number) => {
      mocks.chamadas.ranges.push([inicio, fim]);
      return Promise.resolve({
        data: mocks.estado.linhas,
        error: mocks.estado.erro,
        count: mocks.estado.total,
      });
    };
    builder.limit = () => Promise.resolve({ data: mocks.estado.fontes, error: null });
    return builder;
  };

  return {
    supabase: {
      from: (tabela: string) => {
        mocks.chamadas.tabelas.push(tabela);
        return { select: () => criarBuilder() };
      },
    },
  };
});

vi.mock('@/features/auth', () => ({
  useRBAC: () => mocks.rbac(),
}));

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useWebhookLogs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.estado.linhas = [];
    mocks.estado.total = 0;
    mocks.estado.erro = null;
    mocks.estado.fontes = [];
    mocks.chamadas.tabelas = [];
    mocks.chamadas.filtros = [];
    mocks.chamadas.ranges = [];
    mocks.rbac.mockReturnValue({ isManager: true, isAdmin: false, isLoading: false });
  });

  it('lista os webhooks recebidos com total e fontes disponiveis', async () => {
    mocks.estado.linhas = [
      {
        id: 'w1',
        source: 'external_system',
        event: 'job.updated',
        payload: { id: 7 },
        status_code: null,
        error_message: null,
        created_at: '2026-12-05T12:00:00Z',
      },
    ];
    mocks.estado.total = 25;
    mocks.estado.fontes = [{ source: 'stripe' }, { source: 'external_system' }, { source: 'external_system' }];

    const { result } = renderHook(() => useWebhookLogs(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.logs).toHaveLength(1));
    expect(result.current.total).toBe(25);
    expect(result.current.totalPaginas).toBe(2);
    expect(result.current.podeLer).toBe(true);
    await waitFor(() => expect(result.current.fontes).toEqual(['external_system', 'stripe']));
    expect(mocks.chamadas.ranges[0]).toEqual([0, 19]);
  });

  it('filtra por fonte e por data e pagina pelo range', async () => {
    mocks.estado.total = 100;

    const { result } = renderHook(
      () => useWebhookLogs({ source: 'external_system', de: '2026-12-01', ate: '2026-12-05', pagina: 2 }),
      { wrapper: wrapper() },
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mocks.chamadas.filtros).toEqual([
      ['eq', 'source', 'external_system'],
      ['gte', 'created_at', new Date('2026-12-01T00:00:00.000').toISOString()],
      ['lte', 'created_at', new Date('2026-12-05T23:59:59.999').toISOString()],
    ]);
    expect(mocks.chamadas.ranges[0]).toEqual([40, 59]);
  });

  it('nao consulta e marca sem permissao quando a policy nao alcanca o papel', async () => {
    mocks.rbac.mockReturnValue({ isManager: false, isAdmin: false, isLoading: false });
    mocks.estado.linhas = [{ id: 'w1', source: 'external_system', event: 'job.updated' }];
    mocks.estado.total = 1;

    const { result } = renderHook(() => useWebhookLogs(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Coordenador/admin/operador: a policy devolveria SELECT vazio sem erro, o
    // que a tela leria como "nenhum webhook recebido". O hook nem consulta.
    expect(result.current.podeLer).toBe(false);
    expect(result.current.logs).toEqual([]);
    expect(result.current.total).toBe(0);
    expect(mocks.chamadas.tabelas).toEqual([]);
  });
});
