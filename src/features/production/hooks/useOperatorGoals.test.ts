import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const sessao = vi.hoisted(() => ({ user: { id: 'coord-1' } as { id: string } | null }));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: sessao.user }),
}));

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useOperatorGoals } from './useOperatorGoals';
import { supabase } from '@/integrations/supabase/client';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

/**
 * `from('operator_goals')` cobre as tres formas reais usadas pelo hook:
 * select().order() da leitura, update().eq().select('id').maybeSingle() e
 * delete().eq().select('id').
 */
function mockFrom(opts: {
  updateRow?: { id: string } | null;
  deleteRows?: { id: string }[];
} = {}) {
  const from = vi.fn(() => ({
    select: vi.fn(() => ({
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
    update: vi.fn(() => ({
      eq: vi.fn(() => ({
        select: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: opts.updateRow ?? null,
            error: null,
          }),
        })),
      })),
    })),
    delete: vi.fn(() => ({
      eq: vi.fn(() => ({
        select: vi.fn().mockResolvedValue({ data: opts.deleteRows ?? [], error: null }),
      })),
    })),
  }));
  (supabase.from as unknown as ReturnType<typeof vi.fn>).mockImplementation(from);
  return from;
}

describe('useOperatorGoals — escrita barrada pela RLS', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // A policy e so de coordinator. PostgREST devolve 204 com 0 linhas, nao erro:
  // sem conferir a linha afetada a tela dizia "Meta removida com sucesso" e a
  // meta errada continuava puxando o indicador do operador para baixo.
  it('delete sem linha afetada não é tratado como sucesso', async () => {
    mockFrom({ deleteRows: [] });

    const { result } = renderHook(() => useOperatorGoals(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const erros: unknown[] = [];
    await act(async () => {
      result.current.deleteGoal('goal-1', { onError: (e) => erros.push(e) });
    });

    await waitFor(() => expect(erros).toHaveLength(1));
    expect((erros[0] as Error).message).toMatch(/Nenhuma meta foi removida/);
  });

  it('delete com linha afetada é sucesso', async () => {
    mockFrom({ deleteRows: [{ id: 'goal-1' }] });

    const { result } = renderHook(() => useOperatorGoals(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const ok: boolean[] = [];
    await act(async () => {
      result.current.deleteGoal('goal-1', { onSuccess: () => ok.push(true) });
    });

    await waitFor(() => expect(ok).toEqual([true]));
  });

  it('update sem linha afetada não é tratado como sucesso', async () => {
    mockFrom({ updateRow: null });

    const { result } = renderHook(() => useOperatorGoals(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const erros: unknown[] = [];
    await act(async () => {
      result.current.updateGoal(
        { id: 'goal-1', target_value: 90 },
        { onError: (e) => erros.push(e) }
      );
    });

    await waitFor(() => expect(erros).toHaveLength(1));
    expect((erros[0] as Error).message).toMatch(/Nenhuma meta foi alterada/);
  });

  it('update com linha afetada é sucesso', async () => {
    mockFrom({ updateRow: { id: 'goal-1' } });

    const { result } = renderHook(() => useOperatorGoals(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const ok: boolean[] = [];
    await act(async () => {
      result.current.updateGoal(
        { id: 'goal-1', target_value: 90 },
        { onSuccess: () => ok.push(true) }
      );
    });

    await waitFor(() => expect(ok).toEqual([true]));
  });
});

describe('useOperatorGoals — autoria', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessao.user = { id: 'coord-1' };
  });

  it('não insere meta sem usuário na sessão', async () => {
    const from = mockFrom();
    sessao.user = null;

    const { result } = renderHook(() => useOperatorGoals(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    from.mockClear();

    const erros: unknown[] = [];
    await act(async () => {
      result.current.createGoal(
        {
          operator_id: 'op-1',
          goal_type: 'efficiency',
          target_value: 90,
          period_start: '2026-05-01',
          period_end: '2026-05-31',
        },
        { onError: (e) => erros.push(e) }
      );
    });

    await waitFor(() => expect(erros).toHaveLength(1));
    expect((erros[0] as Error).message).toMatch(/Sessão expirada/);
    expect(from).not.toHaveBeenCalled();
    sessao.user = { id: 'coord-1' };
  });
});
