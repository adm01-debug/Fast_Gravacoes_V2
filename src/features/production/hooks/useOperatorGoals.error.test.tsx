import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const orderMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: (...args: unknown[]) => orderMock(...args) }),
    }),
  },
}));
vi.mock('@/lib/realtimeChannel', () => ({ useRealtimeChannel: () => undefined }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

import { useOperatorGoals } from './useOperatorGoals';

function makeWrapper(client: QueryClient) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

function renderGoals() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useOperatorGoals(), { wrapper: makeWrapper(client) });
}

describe('useOperatorGoals — leitura de operator_goals', () => {
  beforeEach(() => {
    orderMock.mockReset();
  });

  it('expõe o erro quando a leitura falha, em vez de devolver lista vazia silenciosa', async () => {
    // 42501 = insufficient_privilege (RLS): erro real que o retry do react-query não repete.
    const rlsError = Object.assign(new Error('permission denied for table operator_goals'), { code: '42501' });
    orderMock.mockResolvedValue({ data: null, error: rlsError });

    const { result } = renderGoals();

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.isLoading).toBe(false);
    expect(result.current.goals).toEqual([]);
  });

  it('não expõe erro quando a leitura funciona', async () => {
    orderMock.mockResolvedValue({ data: [], error: null });

    const { result } = renderGoals();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeFalsy();
  });
});
