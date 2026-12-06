import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useBlockedIPs, useBlockedIPsHistory } from './useRateLimitLogs';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));

const futuro = new Date(Date.now() + 3_600_000).toISOString();
const passado = new Date(Date.now() - 3_600_000).toISOString();

const bloqueio = (
  id: string,
  campos: { expires_at?: string | null; is_permanent?: boolean; unblocked_at?: string | null },
) => ({
  id,
  ip_address: '10.0.0.1',
  reason: 'abuso',
  blocked_at: passado,
  expires_at: campos.expires_at ?? null,
  is_permanent: campos.is_permanent ?? false,
  blocked_by: null,
  unblocked_at: campos.unblocked_at ?? null,
  unblocked_by: null,
  request_count_at_block: 10,
  created_at: passado,
});

const linhas = [
  bloqueio('vencido', { expires_at: passado }),
  bloqueio('com-prazo-valendo', { expires_at: futuro }),
  bloqueio('permanente', { is_permanent: true }),
  bloqueio('sem-prazo', {}),
];

// Encadeamento do PostgREST usado pelos hooks: select/is/order, resolvido no await.
function builder(data: unknown[]) {
  const chain: Record<string, unknown> = {};
  for (const metodo of ['select', 'is', 'order', 'limit']) {
    chain[metodo] = vi.fn(() => chain);
  }
  chain.then = (
    resolve: (r: { data: unknown[]; error: null }) => unknown,
  ) => Promise.resolve({ data, error: null }).then(resolve);
  return chain;
}

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useBlockedIPs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockImplementation(() => builder(linhas));
  });

  it('tira da lista de ativos o bloqueio cujo prazo ja venceu', async () => {
    const { result } = renderHook(() => useBlockedIPs(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const ids = (result.current.data ?? []).map((ip) => ip.id);
    expect(ids).not.toContain('vencido');
    expect(ids).toEqual(['com-prazo-valendo', 'permanente', 'sem-prazo']);
    expect(result.current.data).toHaveLength(3);
  });

  it('mantem o historico completo, inclusive o bloqueio vencido', async () => {
    const { result } = renderHook(() => useBlockedIPsHistory(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect((result.current.data ?? []).map((ip) => ip.id)).toContain('vencido');
    expect(result.current.data).toHaveLength(4);
  });
});
