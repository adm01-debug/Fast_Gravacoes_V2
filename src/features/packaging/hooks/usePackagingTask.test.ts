import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { usePackagingTask } from './usePackagingTask';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  eq: vi.fn(),
  getTask: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({ update: (patch: Record<string, unknown>) => mocks.update(patch) }),
  },
}));

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: (m: string) => mocks.toastSuccess(m), error: (m: string) => mocks.toastError(m) },
}));

vi.mock('../services/packagingService', () => ({
  packagingService: {
    getTask: (id: string) => mocks.getTask(id),
    listDefects: () => Promise.resolve([]),
    assignToMe: vi.fn(),
    updateStatus: vi.fn(),
    registerPackaging: vi.fn(),
    recordDefect: vi.fn(),
  },
}));

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('usePackagingTask — releaseHold', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.eq.mockImplementation(() => Promise.resolve({ error: null }));
    mocks.update.mockImplementation(() => ({ eq: (col: string, val: string) => mocks.eq(col, val) }));
    mocks.getTask.mockResolvedValue({
      id: 'task-1',
      status: 'on_hold',
      assigned_to: 'operator-1',
      notes: 'Parada por defeito critico',
    });
  });

  it('grava status e observação da liberação no mesmo update, preservando as notas antigas', async () => {
    const { result } = renderHook(() => usePackagingTask('task-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.task).not.toBeNull());

    result.current.releaseHold.mutate({ status: 'in_triage', notes: '  Pecas separadas  ' });

    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update.mock.calls[0][0]).toEqual({
      status: 'in_triage',
      notes: 'Parada por defeito critico\nLiberação da espera: Pecas separadas',
    });
    expect(mocks.eq).toHaveBeenCalledWith('id', 'task-1');
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Tarefa liberada'));
  });

  it('observação só com espaços não libera a tarefa e avisa o erro', async () => {
    const { result } = renderHook(() => usePackagingTask('task-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.task).not.toBeNull());

    result.current.releaseHold.mutate({ status: 'packaging', notes: '   ' });

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Informe a observação da liberação'),
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('erro do banco não reporta sucesso', async () => {
    mocks.eq.mockImplementation(() => Promise.resolve({ error: new Error('permissão negada') }));
    const { result } = renderHook(() => usePackagingTask('task-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.task).not.toBeNull());

    result.current.releaseHold.mutate({ status: 'in_triage', notes: 'Liberado pelo coordenador' });

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('permissão negada'));
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });
});
