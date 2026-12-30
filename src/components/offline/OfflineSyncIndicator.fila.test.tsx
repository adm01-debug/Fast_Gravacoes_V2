import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { FailedAction, PendingAction } from '@/lib/offline/offlineQueue';

const contexto = vi.hoisted(() => ({
  valor: {} as Record<string, unknown>,
}));

vi.mock('@/contexts/OfflineSyncContext', () => ({
  useOfflineSyncContext: () => contexto.valor,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipContent: () => null,
}));

import { OfflineSyncIndicator } from './OfflineSyncIndicator';

const pendente: PendingAction = {
  id: 'p1',
  type: 'update_job',
  payload: { jobId: 'job-1' },
  createdAt: '2026-12-22T10:00:00.000Z',
  retryCount: 1,
};

const rejeitada: FailedAction = {
  ...pendente,
  id: 'f1',
  type: 'register_production',
  failedAt: '2026-12-22T11:00:00.000Z',
  reason: 'conflict',
};

function montar(extra: Record<string, unknown> = {}) {
  contexto.valor = {
    isOnline: true,
    isSyncing: false,
    pendingActions: [] as PendingAction[],
    pendingActionsCount: 0,
    failedActions: [] as FailedAction[],
    failedActionsCount: 0,
    lastSyncedAt: null,
    forceSync: vi.fn(),
    hasCachedData: false,
    clearFailedActions: vi.fn(),
    retryFailedAction: vi.fn(() => true),
    ...extra,
  };
  render(<OfflineSyncIndicator variant="full" />);
}

describe('A.19.10 — fila offline item a item', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lista cada ação pendente com o nome do que ela faz', () => {
    montar({ pendingActions: [pendente], pendingActionsCount: 1 });
    expect(screen.getByTestId('fila-offline')).toBeTruthy();
    expect(screen.getByText(/Atualizar OS/)).toBeTruthy();
    expect(screen.getByText(/aguardando/)).toBeTruthy();
  });

  it('mostra o motivo da rejeição e permite tentar de novo ou descartar só aquela', () => {
    montar({ failedActions: [rejeitada], failedActionsCount: 1 });
    expect(screen.getByText(/Conflito com alteração feita por outra pessoa/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo Registrar produção' }));
    expect(contexto.valor.retryFailedAction).toHaveBeenCalledWith('f1');

    fireEvent.click(screen.getByRole('button', { name: 'Descartar Registrar produção' }));
    expect(contexto.valor.clearFailedActions).toHaveBeenCalledWith('f1');
  });

  it('não mostra a lista quando a fila está limpa', () => {
    montar();
    expect(screen.queryByTestId('fila-offline')).toBeNull();
    expect(screen.getByText('Todos os dados sincronizados')).toBeTruthy();
  });
});
