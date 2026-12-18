import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useOperatorGoals } from './useOperatorGoals';

const mocks = vi.hoisted(() => ({
  linhasApagadas: [] as Array<{ id: string }>,
  idApagado: null as string | null,
  colunaDevolvida: null as string | null,
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  showErrorToast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
      delete: () => ({
        eq: (_coluna: string, valor: string) => {
          mocks.idApagado = valor;
          return {
            select: (colunas: string) => {
              mocks.colunaDevolvida = colunas;
              return Promise.resolve({ data: mocks.linhasApagadas, error: null });
            },
          };
        },
      }),
    }),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

vi.mock('@/lib/errorHandling', () => ({
  showErrorToast: mocks.showErrorToast,
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'coord-1' } }),
}));

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: () => undefined,
}));

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useOperatorGoals — exclusão de meta (item 23)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.linhasApagadas = [];
    mocks.idApagado = null;
    mocks.colunaDevolvida = null;
  });

  // operator_goals só deixa coordenador escrever ("Coordinators can manage operator
  // goals", ALL). Para quem não é coordenador o DELETE volta 204 com zero linhas —
  // sem erro. Sem conferir as linhas afetadas o hook dizia "Meta removida com
  // sucesso" e a meta reaparecia no próximo refetch.
  it('não declara sucesso quando o RLS barra o DELETE e nenhuma linha é afetada', async () => {
    mocks.linhasApagadas = [];

    const { result } = renderHook(() => useOperatorGoals(), { wrapper: wrapper() });

    result.current.deleteGoal('meta-1');

    await waitFor(() => {
      expect(mocks.showErrorToast).toHaveBeenCalled();
    });

    expect(mocks.idApagado).toBe('meta-1');
    expect(mocks.colunaDevolvida).toBe('id');
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.showErrorToast.mock.calls[0][1]).toBe('Erro ao remover meta');
  });

  it('confirma sucesso quando o DELETE devolve a linha apagada', async () => {
    mocks.linhasApagadas = [{ id: 'meta-1' }];

    const { result } = renderHook(() => useOperatorGoals(), { wrapper: wrapper() });

    result.current.deleteGoal('meta-1');

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Meta removida com sucesso');
    });

    expect(mocks.showErrorToast).not.toHaveBeenCalled();
  });
});
