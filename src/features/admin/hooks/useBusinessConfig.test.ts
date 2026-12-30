import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useBusinessConfig } from './useBusinessConfig';

const mocks = vi.hoisted(() => ({
  store: {
    linhas: [] as Array<Record<string, unknown>>,
    upserts: [] as Array<Record<string, unknown>>,
    updates: [] as Array<Record<string, unknown>>,
    /** `null` simula gravacao escondida pela RLS: 204 sem linha, sem erro. */
    linhaDevolvida: { key: 'ok' } as Record<string, unknown> | null,
  },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => Promise.resolve({ data: mocks.store.linhas, error: null }),
      upsert: (linha: Record<string, unknown>) => {
        mocks.store.upserts.push(linha);
        return {
          select: () => ({
            maybeSingle: () => Promise.resolve({ data: mocks.store.linhaDevolvida, error: null }),
          }),
        };
      },
      update: (patch: Record<string, unknown>) => {
        mocks.store.updates.push(patch);
        return {
          eq: () => ({
            select: () => ({
              single: () => Promise.resolve({ data: mocks.store.linhaDevolvida, error: null }),
              maybeSingle: () => Promise.resolve({ data: mocks.store.linhaDevolvida, error: null }),
            }),
          }),
        };
      },
    }),
  },
}));

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: mocks.toastError }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'gestor-1' } }) }));

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useBusinessConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.store.linhas = [{ key: 'buffer_size', value: 3, description: null, updated_at: null, updated_by: null }];
    mocks.store.upserts = [];
    mocks.store.updates = [];
    mocks.store.linhaDevolvida = { key: 'ok' };
  });

  it('cria a chave que nunca foi semeada em vez de tentar atualizar linha inexistente', async () => {
    const { result } = renderHook(() => useBusinessConfig(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await result.current.updateConfig({ key: 'quality_threshold_warning', value: 92 });

    // `quality_threshold_warning` e `speed_threshold_warning` nao estao em
    // nenhuma migration: um UPDATE por `key` nao acha linha e a gravacao
    // se perderia em silencio.
    expect(mocks.store.updates).toHaveLength(0);
    expect(mocks.store.upserts).toHaveLength(1);
    expect(mocks.store.upserts[0]).toMatchObject({ key: 'quality_threshold_warning', value: 92, updated_by: 'gestor-1' });
  });

  it('falha quando a RLS esconde a gravacao (0 linhas, sem erro)', async () => {
    mocks.store.linhaDevolvida = null;
    const { result } = renderHook(() => useBusinessConfig(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(result.current.updateConfig({ key: 'buffer_size', value: 5 })).rejects.toThrow(/gravada/i);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('expoe o erro de leitura para a tela nao mostrar default como se fosse do banco', async () => {
    const { result } = renderHook(() => useBusinessConfig(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeNull();
  });
});
