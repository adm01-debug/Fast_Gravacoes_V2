import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: vi.fn(),
  usePresenceChannel: vi.fn(() => null),
  __resetRealtimeRegistryForTests: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useTraceabilityMutations } from './useTraceability';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

// Simula o UPDATE do Supabase: `row` null = policy barrou (204 sem linha).
function mockUpdateReturning(row: { id: string } | null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null });
  const select = vi.fn(() => ({ maybeSingle }));
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn(() => ({ eq }));
  (supabase.from as unknown as Mock).mockReturnValue({ update });
  return { update, eq, select, maybeSingle };
}

describe('useTraceabilityMutations.updateLot — bloqueio/quarentena barrado pela policy', () => {
  beforeEach(() => vi.clearAllMocks());

  it('falha quando o UPDATE não afeta nenhuma linha e não confirma sucesso na tela', async () => {
    const { select } = mockUpdateReturning(null);
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await expect(
      result.current.updateLot.mutateAsync({ id: 'lot-1', status: 'blocked' })
    ).rejects.toThrow('Nenhum lote foi alterado');

    expect(select).toHaveBeenCalledWith('id');
    expect(toast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it('confirma sucesso somente quando o UPDATE devolve a linha alterada', async () => {
    const { update, eq } = mockUpdateReturning({ id: 'lot-1' });
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.updateLot.mutateAsync({ id: 'lot-1', status: 'quarantine' });
    });

    expect(update).toHaveBeenCalledWith({ status: 'quarantine' });
    expect(eq).toHaveBeenCalledWith('id', 'lot-1');
    expect(toast.success).toHaveBeenCalledWith('Lote atualizado');
  });
});
