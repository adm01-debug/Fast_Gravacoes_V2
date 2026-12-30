import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// N61: o app ja tinha o toast "Desfazer" completo (ToastContainer +
// toast.undo, montado via AppProviders -> ProductDesignProvider) e nenhum
// ponto do sistema o usava. Arrastar a OS entre colunas no Kanban mexe no
// status de producao e sincroniza o Bitrix24, entao precisa de desfazer.
const { updateStatus, undo, success } = vi.hoisted(() => ({
  updateStatus: vi.fn(),
  undo: vi.fn(),
  success: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success, error: vi.fn() },
}));
vi.mock('@/features/notifications/components/ToastWithUndo', () => ({
  toast: { undo },
}));
vi.mock('../services/jobsService', async importOriginal => {
  const actual = await importOriginal<typeof import('../services/jobsService')>();
  return {
    ...actual,
    jobsService: { ...actual.jobsService, updateStatus },
  };
});
vi.mock('@/features/jobs/services/jobStateMachine', () => ({
  assertTransition: vi.fn(),
}));

import { useKanbanDragDrop } from './useKanbanDragDrop';

const MARCA_DO_CARTAO = '2026-12-05T10:00:00.000Z';
// A.18.75: o banco devolve a marca nova na gravacao; e ela (nao a do cartao)
// que o Desfazer precisa enviar como expectedUpdatedAt.
const MARCA_APOS_MOVER = '2026-12-05T10:00:03.000Z';

const draggedJob = {
  id: 'job-1',
  status: 'pending',
  updated_at: MARCA_DO_CARTAO,
  actual_start_time: null,
  actual_end_time: null,
  operator_id: null,
} as never;

describe('useKanbanDragDrop', () => {
  beforeEach(() => {
    updateStatus.mockReset().mockResolvedValue({ updated_at: MARCA_APOS_MOVER });
    undo.mockReset();
    success.mockReset();
  });

  it('oferece desfazer apos mover a OS, devolvendo-a ao status anterior', async () => {
    const onJobsUpdate = vi.fn();
    const { result } = renderHook(() =>
      useKanbanDragDrop({ jobs: [draggedJob], onJobsUpdate })
    );

    // Arrasto real: cartao na coluna 'pending' solto sobre a coluna 'in_progress'
    const dragEnd = {
      active: { id: 'job-1' },
      over: { id: 'col-in-progress', data: { current: { type: 'column', status: 'in_progress' } } },
    } as unknown as Parameters<typeof result.current.handleDragEnd>[0];

    await act(async () => {
      await result.current.handleDragEnd(dragEnd);
    });

    expect(updateStatus).toHaveBeenNthCalledWith(1, 'job-1', 'in_progress', undefined, {
      expectedUpdatedAt: MARCA_DO_CARTAO,
    });
    expect(undo).toHaveBeenCalledTimes(1);

    const [mensagem, onUndo] = undo.mock.calls[0] as [string, () => void];
    expect(typeof mensagem).toBe('string');

    await act(async () => {
      onUndo();
    });

    // O desfazer volta pelo mesmo servico, nao por update cru
    expect(updateStatus).toHaveBeenNthCalledWith(2, 'job-1', 'pending', undefined, {
      expectedUpdatedAt: MARCA_APOS_MOVER,
      restore: { actual_start_time: null, actual_end_time: null, operator_id: null },
    });
  });

  it('A.18.75: desfazer do arrasto usa o updated_at devolvido pelo banco e restaura inicio/fim/operador', async () => {
    const comCarimbos = {
      id: 'job-1',
      status: 'pending',
      updated_at: '2026-12-05T10:00:00.000Z',
      actual_start_time: '2026-12-05T09:00:00.000Z',
      actual_end_time: null,
      operator_id: 'op-9',
    } as never;
    updateStatus.mockResolvedValueOnce({ id: 'job-1', updated_at: '2026-12-05T10:00:05.000Z' });
    const onJobsUpdate = vi.fn();
    const { result } = renderHook(() =>
      useKanbanDragDrop({ jobs: [comCarimbos], onJobsUpdate })
    );

    const dragEnd = {
      active: { id: 'job-1' },
      over: { id: 'col-production', data: { current: { type: 'column', status: 'production' } } },
    } as unknown as Parameters<typeof result.current.handleDragEnd>[0];

    await act(async () => {
      await result.current.handleDragEnd(dragEnd);
    });

    const [, onUndo] = undo.mock.calls[0] as [string, () => void];
    await act(async () => {
      onUndo();
    });

    expect(updateStatus).toHaveBeenNthCalledWith(2, 'job-1', 'pending', undefined, {
      expectedUpdatedAt: '2026-12-05T10:00:05.000Z',
      restore: {
        actual_start_time: '2026-12-05T09:00:00.000Z',
        actual_end_time: null,
        operator_id: 'op-9',
      },
    });
  });
});
