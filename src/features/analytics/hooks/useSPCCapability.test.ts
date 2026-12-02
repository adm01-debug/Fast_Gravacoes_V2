import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useSPCMutations } from './useSPC';
import { supabase } from '@/integrations/supabase/client';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useSPCMutations.saveCapabilitySnapshot', () => {
  beforeEach(() => vi.clearAllMocks());

  const payload = {
    parameter_id: 'param-1',
    period_start: '2026-02-01T08:00:00Z',
    period_end: '2026-02-06T08:00:00Z',
    sample_count: 6,
    mean: 10.03,
    std_deviation: 0.02,
    cp: 1.42,
    cpk: 1.21,
  };

  it('grava o snapshot de capacidade em spc_capability_history', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    (supabase.from as unknown as Mock).mockReturnValue({ insert });

    const { result } = renderHook(() => useSPCMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.saveCapabilitySnapshot.mutateAsync(payload);
    });

    expect(supabase.from).toHaveBeenCalledWith('spc_capability_history');
    expect(insert).toHaveBeenCalledWith(payload);
  });

  it('propaga erro do banco para o tratamento de erro da tela', async () => {
    const insert = vi.fn().mockResolvedValue({ error: { message: 'permissão negada' } });
    (supabase.from as unknown as Mock).mockReturnValue({ insert });

    const { result } = renderHook(() => useSPCMutations(), { wrapper: createWrapper() });

    act(() => {
      result.current.saveCapabilitySnapshot.mutate(payload);
    });

    await waitFor(() => expect(result.current.saveCapabilitySnapshot.isError).toBe(true));
  });
});
