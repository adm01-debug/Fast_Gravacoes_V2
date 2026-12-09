import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { isBlockedIPActive, useBlockedIPs, useBlockedIPsHistory, useUnblockIP, type BlockedIP } from './useRateLimitLogs';

const { orMock, isMock, selectMock, fromMock, getUserMock } = vi.hoisted(() => {
  const orMock = vi.fn();
  const isMock = vi.fn();
  const selectMock = vi.fn();
  const fromMock = vi.fn();
  const getUserMock = vi.fn();
  return { orMock, isMock, selectMock, fromMock, getUserMock };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
    auth: { getUser: () => getUserMock() },
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const futuro = new Date(Date.now() + 3_600_000).toISOString();
const passado = new Date(Date.now() - 3_600_000).toISOString();

const bloqueio = (over: Partial<BlockedIP> = {}): BlockedIP => ({
  id: 'b1',
  ip_address: '10.0.0.1',
  reason: 'forca bruta',
  blocked_at: passado,
  expires_at: futuro,
  is_permanent: false,
  blocked_by: null,
  unblocked_at: null,
  unblocked_by: null,
  request_count_at_block: 12,
  created_at: passado,
  ...over,
});

const criarWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

describe('isBlockedIPActive', () => {
  it('conta permanente e validade no futuro como bloqueio ativo', () => {
    expect(isBlockedIPActive(bloqueio({ is_permanent: true, expires_at: null }))).toBe(true);
    expect(isBlockedIPActive(bloqueio({ expires_at: futuro }))).toBe(true);
  });

  it('não conta validade vencida, ausente nem IP já desbloqueado', () => {
    expect(isBlockedIPActive(bloqueio({ expires_at: passado }))).toBe(false);
    expect(isBlockedIPActive(bloqueio({ expires_at: null }))).toBe(false);
    expect(isBlockedIPActive(bloqueio({ expires_at: futuro, unblocked_at: passado }))).toBe(false);
  });
});

describe('useBlockedIPs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockImplementation(() => ({ select: selectMock }));
    selectMock.mockImplementation(() => ({ is: isMock }));
    isMock.mockImplementation(() => ({ or: orMock }));
    orMock.mockImplementation(() => ({
      order: vi.fn().mockResolvedValue({ data: [bloqueio()], error: null }),
    }));
  });

  it('pede ao banco só bloqueio permanente ou com validade no futuro', async () => {
    const { result } = renderHook(() => useBlockedIPs(), { wrapper: criarWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fromMock).toHaveBeenCalledWith('blocked_ips');
    expect(isMock).toHaveBeenCalledWith('unblocked_at', null);
    const filtro = orMock.mock.calls[0][0] as string;
    expect(filtro).toContain('is_permanent.eq.true');
    expect(filtro).toMatch(/expires_at\.gt\.\d{4}-\d{2}-\d{2}T/);
    expect(result.current.data).toHaveLength(1);
  });
});

describe('useBlockedIPsHistory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockImplementation(() => ({
      select: () => ({
        order: () => ({
          limit: vi.fn().mockResolvedValue({
            data: [
              bloqueio({ id: 'vencido', expires_at: passado }),
              bloqueio({ id: 'valendo', expires_at: futuro }),
            ],
            error: null,
          }),
        }),
      }),
    }));
  });

  it('mantém o histórico completo, inclusive o bloqueio vencido (alimenta a aba Expirados)', async () => {
    const { result } = renderHook(() => useBlockedIPsHistory(), { wrapper: criarWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect((result.current.data ?? []).map((ip) => ip.id)).toEqual(['vencido', 'valendo']);
  });
});

describe('useUnblockIP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    fromMock.mockImplementation(() => ({
      update: () => ({ eq: vi.fn().mockResolvedValue({ error: null }) }),
    }));
  });

  it('invalida a lista de ativos e o histórico que alimenta a aba Expirados', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 0 } },
    });
    const invalidar = vi.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useUnblockIP(), { wrapper });
    await result.current.mutateAsync('vencido');

    await waitFor(() =>
      expect(invalidar).toHaveBeenCalledWith({ queryKey: ['blocked-ips'] })
    );
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['blocked-ips-history'] });
  });
});
