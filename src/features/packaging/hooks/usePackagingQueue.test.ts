import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const listTasks = vi.hoisted(() => vi.fn());
const canal = vi.hoisted(() => ({ aoMudar: undefined as undefined | (() => void), tabelas: [] as unknown[] }));

vi.mock('../services/packagingService', () => ({ packagingService: { listTasks } }));
vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: (_nome: string, tabelas: unknown[], aoMudar: () => void) => {
    canal.tabelas = tabelas;
    canal.aoMudar = aoMudar;
  },
}));

import { usePackagingQueue } from './usePackagingQueue';
import type { PackagingTaskStatus } from '../types/packaging.schema';

function renderizar(status?: PackagingTaskStatus[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => usePackagingQueue(status), {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client }, children),
  });
}

describe('usePackagingQueue', () => {
  beforeEach(() => {
    listTasks.mockReset();
    listTasks.mockResolvedValue([{ id: 't1' }]);
  });

  it('sem status, lista a fila inteira', async () => {
    const { result } = renderizar();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listTasks).toHaveBeenCalledWith(undefined);
    expect(result.current.data).toEqual([{ id: 't1' }]);
  });

  it('com completedSince, pede concluidas desde o instante no servidor', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(
      () => usePackagingQueue('ready_to_ship', { completedSince: '2027-01-01T03:00:00.000Z' }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) =>
          React.createElement(QueryClientProvider, { client }, children),
      },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listTasks).toHaveBeenCalledWith({
      status: 'ready_to_ship',
      completedSince: '2027-01-01T03:00:00.000Z',
    });
  });

  it('com status, repassa o filtro ao serviço', async () => {
    const { result } = renderizar(['packaging']);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listTasks).toHaveBeenCalledWith({ status: ['packaging'] });
  });

  it('mudança em tempo real em packaging_tasks recarrega a fila', async () => {
    const { result } = renderizar();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(canal.tabelas).toEqual([{ table: 'packaging_tasks' }]);
    // Ler `data` antes: o React Query só re-renderiza por propriedade já lida.
    expect(result.current.data).toHaveLength(1);

    listTasks.mockResolvedValue([{ id: 't1' }, { id: 't2' }]);
    await act(async () => { canal.aoMudar?.(); });

    await waitFor(() => expect(result.current.data).toHaveLength(2));
  });
});
