import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { DragEndEvent } from '@dnd-kit/core';

const { updateStatus } = vi.hoisted(() => ({ updateStatus: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ update: () => ({ eq: () => Promise.resolve({ error: null }) }) }) },
}));

vi.mock('@/features/jobs/services/jobsService', () => ({
  jobsService: { updateStatus },
  JobConflictError: class JobConflictError extends Error {},
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/features/notifications/components/ToastWithUndo', () => ({
  toast: { undo: vi.fn() },
}));

import { toast } from 'sonner';
import { useKanbanDragDrop } from './useKanbanDragDrop';

const job = (id: string, status: string) => ({
  id,
  status,
  updated_at: '2026-12-10T10:00:00.000Z',
}) as never;

const dropNaColuna = (id: string, status: string) => ({
  active: { id },
  over: { id: `col-${status}`, data: { current: { type: 'column', status } } },
}) as unknown as DragEndEvent;

describe('useKanbanDragDrop — limite de WIP', () => {
  beforeEach(() => {
    updateStatus.mockReset();
    updateStatus.mockResolvedValue(undefined);
    vi.mocked(toast.error).mockClear();
  });

  it('nao move a OS quando a coluna de destino ja esta no limite', async () => {
    const jobs = [job('alvo', 'ready'), ...Array.from({ length: 10 }, (_, i) => job(`p${i}`, 'production'))];

    const { result } = renderHook(() =>
      useKanbanDragDrop({ jobs, onJobsUpdate: vi.fn() }),
    );

    await act(async () => {
      await result.current.handleDragEnd(dropNaColuna('alvo', 'production'));
    });

    expect(updateStatus).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'Limite de WIP atingido',
      expect.objectContaining({ description: expect.stringContaining('10/10') }),
    );
  });

  it('move a OS quando a coluna de destino tem vaga', async () => {
    const jobs = [job('alvo', 'ready'), ...Array.from({ length: 9 }, (_, i) => job(`p${i}`, 'production'))];

    const { result } = renderHook(() =>
      useKanbanDragDrop({ jobs, onJobsUpdate: vi.fn() }),
    );

    await act(async () => {
      await result.current.handleDragEnd(dropNaColuna('alvo', 'production'));
    });

    expect(updateStatus).toHaveBeenCalledWith(
      'alvo',
      'production',
      undefined,
      expect.objectContaining({ expectedUpdatedAt: '2026-12-10T10:00:00.000Z' }),
    );
  });
});