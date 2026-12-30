import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const showErrorToast = vi.fn();
vi.mock('@/lib/errorHandling', () => ({
  showErrorToast: (...a: unknown[]) => showErrorToast(...a),
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'operador-entrando' } }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useShiftHandoverMutations } from './useShiftHandoverMutations';
import { supabase } from '@/integrations/supabase/client';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

/**
 * `shift_handovers` tem a pré-busca do aceite (select) e o UPDATE em si.
 * `updateResult` é o que o PostgREST devolve no UPDATE: barrado pela RLS ele
 * volta 204 — `{ data: null, error: null }`, sem linha e sem erro.
 */
function mockFrom(updateResult: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn().mockResolvedValue(updateResult);
  const updateChain = {
    eq: vi.fn(() => updateChain),
    select: vi.fn(() => updateChain),
    maybeSingle,
  };
  const fetchChain = {
    select: vi.fn(() => fetchChain),
    eq: vi.fn(() => fetchChain),
    single: vi.fn().mockResolvedValue({
      data: { outgoing_operator_id: 'operador-saindo', status: 'pending_acceptance' },
      error: null,
    }),
  };
  (supabase.from as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
    select: fetchChain.select,
    update: vi.fn(() => updateChain),
  });
  return { maybeSingle, updateChain };
}

describe('useShiftHandoverMutations - acceptHandover', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('não confirma aceite quando a RLS barra o UPDATE (204 sem linha)', async () => {
    mockFrom({ data: null, error: null });

    const { result } = renderHook(() => useShiftHandoverMutations(), { wrapper: createWrapper() });

    await expect(result.current.acceptHandover.mutateAsync('handover-1')).rejects.toThrow(
      /Sem permissão para aceitar esta passagem de turno/
    );

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalledWith('Passagem de turno aceita');
  });

  it('confirma aceite quando o UPDATE devolve a linha gravada', async () => {
    const { updateChain } = mockFrom({ data: { id: 'handover-1' }, error: null });

    const { result } = renderHook(() => useShiftHandoverMutations(), { wrapper: createWrapper() });

    await result.current.acceptHandover.mutateAsync('handover-1');

    expect(updateChain.select).toHaveBeenCalledWith('id');
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Passagem de turno aceita'));
    expect(showErrorToast).not.toHaveBeenCalled();
  });
});
