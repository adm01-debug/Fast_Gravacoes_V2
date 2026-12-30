import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const { toastSpy } = vi.hoisted(() => ({ toastSpy: vi.fn() }));
let leituraFalha = false;
let linhaDoBanco: { favorites: unknown } | null = null;
const gravacoes: unknown[] = [];

vi.mock('sonner', () => ({ toast: Object.assign((...a: unknown[]) => toastSpy(...a), { success: (...a: unknown[]) => toastSpy(...a), error: (...a: unknown[]) => toastSpy(...a), warning: (...a: unknown[]) => toastSpy(...a), info: (...a: unknown[]) => toastSpy(...a), dismiss: vi.fn() }) }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve(
              leituraFalha
                ? { data: null, error: { message: 'permission denied', code: '42501' } }
                : { data: linhaDoBanco, error: null },
            ),
        }),
      }),
      update: (patch: Record<string, unknown>) => {
        gravacoes.push(patch);
        return { eq: () => Promise.resolve({ error: null }) };
      },
      insert: (rows: unknown[]) => {
        gravacoes.push(rows);
        return Promise.resolve({ error: null });
      },
      upsert: () => ({ then: (r: (v: { error: null }) => void) => r({ error: null }) }),
    }),
    channel: () => {
      const ch: Record<string, unknown> = {};
      ch.on = () => ch;
      ch.subscribe = () => ch;
      return ch;
    },
    removeChannel: () => undefined,
  },
}));

import { useQuickFavorites } from './useQuickFavorites';

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useQuickFavorites — falha de leitura (etapa 102)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gravacoes.length = 0;
    leituraFalha = false;
    linhaDoBanco = null;
    localStorage.clear();
  });

  it('leitura com erro nao vira "favoritos padrao": expoe o erro e lista vazia', async () => {
    leituraFalha = true;
    const { result } = renderHook(() => useQuickFavorites(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.favorites).toEqual([]);
  });

  it('depois de falha de leitura, adicionar favorito NAO grava (nao sobrescreve o que esta salvo)', async () => {
    leituraFalha = true;
    const { result } = renderHook(() => useQuickFavorites(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.error).toBeTruthy());

    act(() => {
      result.current.addFavorite({ id: 'jobs', label: 'OS', path: '/jobs', icon: 'Briefcase' } as never);
    });

    expect(gravacoes).toHaveLength(0);
    expect(toastSpy).toHaveBeenCalledWith(
      'Favoritos não carregados',
      expect.objectContaining({ description: expect.any(String) }),
    );
  });

  it('depois de falha de leitura, remover favorito tambem NAO grava', async () => {
    leituraFalha = true;
    const { result } = renderHook(() => useQuickFavorites(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.error).toBeTruthy());

    act(() => { result.current.removeFavorite('jobs'); });

    expect(gravacoes).toHaveLength(0);
  });

  it('linha ausente continua sendo "usuario sem favoritos": entrega o padrao e permite gravar', async () => {
    linhaDoBanco = null;
    const { result } = renderHook(() => useQuickFavorites(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.favorites.length).toBeGreaterThan(0));
    expect(result.current.error).toBeFalsy();

    act(() => { result.current.removeFavorite(result.current.favorites[0].id); });
    await waitFor(() => expect(gravacoes.length).toBeGreaterThan(0));
  });
});
