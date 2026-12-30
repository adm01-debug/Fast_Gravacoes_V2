import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { AuthProvider } from './AuthProvider';
import { useAuth } from '../hooks/useAuth';

// Isolamento de cache entre usuários e refresh de token concorrente (A.15.30).

type Sessao = { user: { id: string; email: string }; access_token: string } | null;
type Ouvinte = (event: string, session: Sessao) => void;

const mocks = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  invoke: vi.fn(),
  from: vi.fn(),
  clearAll: vi.fn(() => Promise.resolve()),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: mocks.onAuthStateChange,
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      signOut: mocks.signOut,
      refreshSession: vi.fn(),
    },
    from: mocks.from,
    rpc: vi.fn(),
    functions: { invoke: mocks.invoke },
  },
}));

vi.mock('@/hooks/useDeviceDetection', () => ({
  useDeviceDetection: () => ({ checkDevice: vi.fn().mockResolvedValue({ isNewDevice: false }) }),
}));

vi.mock('@/lib/offlineStorage', () => ({ offlineStorage: { clearAll: mocks.clearAll } }));

const sessao = (id: string, token = 'tok-1'): Sessao => ({
  user: { id, email: `${id}@example.com` },
  access_token: token,
});

let queryClient: QueryClient;
let emitir: Ouvinte;

function montar() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useAuth(), { wrapper });
}

describe('AuthProvider — isolamento entre usuários e refresh concorrente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mocks.onAuthStateChange.mockImplementation((cb: Ouvinte) => {
      emitir = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.invoke.mockResolvedValue({ data: { geo_blocked: false, blocked_by_ip: false }, error: null });
    const consulta: Record<string, unknown> = {
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      then: (resolver: (v: unknown) => unknown) => resolver({ data: [], error: null }),
    };
    consulta.select = () => consulta;
    consulta.eq = () => consulta;
    mocks.from.mockReturnValue(consulta);
  });

  it('SIGNED_OUT esvazia o cache de consultas e o armazenamento offline', async () => {
    const { result } = montar();
    act(() => emitir('INITIAL_SESSION', sessao('usuario-a')));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    queryClient.setQueryData(['jobs'], [{ id: 'os-do-usuario-a' }]);

    act(() => emitir('SIGNED_OUT', null));

    expect(result.current.user).toBeNull();
    expect(queryClient.getQueryData(['jobs'])).toBeUndefined();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(mocks.clearAll).toHaveBeenCalledTimes(1);
  });

  it('o usuário que entra depois não enxerga o cache do anterior', async () => {
    const { result } = montar();
    act(() => emitir('INITIAL_SESSION', sessao('usuario-a')));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    queryClient.setQueryData(['jobs'], [{ id: 'os-do-usuario-a' }]);

    act(() => emitir('SIGNED_OUT', null));
    act(() => emitir('SIGNED_IN', sessao('usuario-b')));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.user?.id).toBe('usuario-b');
    expect(queryClient.getQueryData(['jobs'])).toBeUndefined();
  });

  it('vários TOKEN_REFRESHED simultâneos não refazem o gate, não deslogam e mantêm o cache', async () => {
    const { result } = montar();
    act(() => emitir('INITIAL_SESSION', sessao('usuario-a')));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // Sessão restaurada passa pelo gate uma vez.
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    queryClient.setQueryData(['jobs'], [{ id: 'os-do-usuario-a' }]);

    act(() => {
      for (let i = 2; i <= 6; i++) emitir('TOKEN_REFRESHED', sessao('usuario-a', `tok-${i}`));
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.session?.access_token).toBe('tok-6');
    expect(result.current.user?.id).toBe('usuario-a');
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.clearAll).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(['jobs'])).toEqual([{ id: 'os-do-usuario-a' }]);
  });
});
