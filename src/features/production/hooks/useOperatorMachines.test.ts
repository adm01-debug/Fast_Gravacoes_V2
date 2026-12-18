import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/errorHandling', () => ({
  showErrorToast: vi.fn(),
  createAppError: vi.fn(() => ({ code: 'unknown', message: 'erro' })),
  traduzirErroParaUsuario: vi.fn((erro: Error) => erro),
}));

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: vi.fn(),
}));

vi.mock('@/features/auth', () => ({
  useAuth: vi.fn(),
  useRBAC: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useOperatorMachines } from './useOperatorMachines';
import { supabase } from '@/integrations/supabase/client';
import { useAuth, useRBAC } from '@/features/auth';
import { showErrorToast } from '@/lib/errorHandling';
import { toast } from 'sonner';

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

/** Mock de `supabase.from('operator_machines')`: SELECT da lista e DELETE
 *  com `.select('id')` (linhas afetadas). */
function mockFrom(deleteRows: { id: string }[]) {
  const deleteSelect = vi.fn().mockResolvedValue({ data: deleteRows, error: null });
  const eqMachine = () => ({ select: deleteSelect });
  const listChain: Record<string, unknown> = {};
  listChain.eq = () => listChain;
  listChain.then = (resolve: (value: unknown) => unknown) =>
    Promise.resolve({ data: [{ id: 'om1', operator_id: 'op-1', machine_id: 'm1', assigned_at: '2026-01-01', assigned_by: null }], error: null }).then(resolve);

  vi.mocked(supabase.from).mockReturnValue({
    select: () => listChain,
    delete: () => ({ eq: () => ({ eq: eqMachine }) }),
  } as never);

  return { deleteSelect };
}

describe('useOperatorMachines — desalocacao barrada pela RLS', () => {
  beforeEach(() => {
    vi.mocked(toast.success).mockClear();
    vi.mocked(showErrorToast).mockClear();
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'user-1' } } as never);
    vi.mocked(useRBAC).mockReturnValue({ isCoordinator: true } as never);
  });

  it('DELETE que volta 0 linhas rejeita em vez de dizer "Máquina removida com sucesso"', async () => {
    mockFrom([]);
    const { result } = renderHook(() => useOperatorMachines(), { wrapper: makeWrapper() });

    await expect(
      result.current.unassignMachine.mutateAsync({ operatorId: 'op-1', machineId: 'm1' }),
    ).rejects.toThrow('Nenhuma máquina foi removida');

    expect(toast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
  });

  it('DELETE que apaga a linha confirma sucesso', async () => {
    mockFrom([{ id: 'om1' }]);
    const { result } = renderHook(() => useOperatorMachines(), { wrapper: makeWrapper() });

    await result.current.unassignMachine.mutateAsync({ operatorId: 'op-1', machineId: 'm1' });

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Máquina removida com sucesso'));
    expect(showErrorToast).not.toHaveBeenCalled();
  });

  it('gestor (sem papel coordinator) nao recebe permissao de gerenciar', async () => {
    vi.mocked(useRBAC).mockReturnValue({ isCoordinator: false } as never);
    mockFrom([]);
    const { result } = renderHook(() => useOperatorMachines(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canManageMachines).toBe(false);
  });
});
