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

const draggedJob = {
  id: 'job-1',
  status: 'pending',
  updated_at: '2026-12-05T10:00:00.000Z',
} as never;

describe('useKanbanDragDrop', () => {
  beforeEach(() => {
    updateStatus.mockReset().mockResolvedValue({});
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
      expectedUpdatedAt: '2026-12-05T10:00:00.000Z',
    });
    expect(undo).toHaveBeenCalledTimes(1);

    const [mensagem, onUndo] = undo.mock.calls[0] as [string, () => void];
    expect(typeof mensagem).toBe('string');

    await act(async () => {
      onUndo();
    });

    // O desfazer volta pelo mesmo servico, nao por update cru
    expect(updateStatus).toHaveBeenNthCalledWith(2, 'job-1', 'pending', undefined, {
      expectedUpdatedAt: null,
    });
  });
});
