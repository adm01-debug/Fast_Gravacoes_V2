import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useMfaStatus } from './useMfaStatus';

const mocks = vi.hoisted(() => ({
  inFn: vi.fn(),
  auth: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ in: mocks.inFn }),
    }),
  },
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => mocks.auth(),
}));

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useMfaStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockReturnValue({ role: 'coordinator' });
    mocks.inFn.mockResolvedValue({
      data: [
        { user_id: 'op-1', totp_enabled: true, totp_verified_at: '2026-11-02T10:00:00Z' },
        { user_id: 'op-2', totp_enabled: false, totp_verified_at: null },
      ],
      error: null,
    });
  });

  it('coordenador ve quem ativou o 2FA e desde quando', async () => {
    const { result } = renderHook(() => useMfaStatus(['op-1', 'op-2', 'op-3']), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.statusByUser.size).toBe(2));

    expect(result.current.canRead).toBe(true);
    expect(result.current.statusByUser.get('op-1')).toEqual({
      enabled: true,
      verifiedAt: '2026-11-02T10:00:00Z',
    });
    expect(result.current.statusByUser.get('op-2')?.enabled).toBe(false);
    // Sem registro no espelho = desconhecido/nao ativado, nunca erro.
    expect(result.current.statusByUser.get('op-3')).toBeUndefined();
    expect(result.current.error).toBeNull();
    expect(mocks.inFn).toHaveBeenCalledWith('user_id', ['op-1', 'op-2', 'op-3']);
  });

  it('operador nao consulta a tabela (policy exige coordinator/manager)', async () => {
    mocks.auth.mockReturnValue({ role: 'operator' });

    const { result } = renderHook(() => useMfaStatus(['op-1']), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canRead).toBe(false);
    expect(mocks.inFn).not.toHaveBeenCalled();
    expect(result.current.statusByUser.size).toBe(0);
  });

  it('admin nao consulta: app_private.has_role e estrito e admin nao herda coordinator', async () => {
    mocks.auth.mockReturnValue({ role: 'admin' });

    const { result } = renderHook(() => useMfaStatus(['op-1']), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canRead).toBe(false);
    expect(mocks.inFn).not.toHaveBeenCalled();
  });

  it('erro de leitura vira error, sem virar lista vazia silenciosa', async () => {
    mocks.inFn.mockResolvedValue({ data: null, error: { message: 'permission denied' } });

    const { result } = renderHook(() => useMfaStatus(['op-1']), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.statusByUser.size).toBe(0);
  });
});
