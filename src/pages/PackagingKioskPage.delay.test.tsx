import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

const updateStatus = vi.fn();
const estado = { nivel: 'overdue' as 'overdue' | 'ok' };

const tarefa = {
  id: 't1',
  status: 'packaging',
  created_at: '2026-12-01T10:00:00Z',
  started_at: null,
  completed_at: null,
  received_quantity: 10,
  jobs: { order_number: 'OS-1', client: 'Acme' },
};

vi.mock('@/features/packaging/hooks/usePackagingQueue', () => ({
  usePackagingQueue: () => ({ data: [tarefa], isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock('@/features/packaging/hooks/usePackagingSettings', () => ({
  usePackagingSettings: () => ({ data: {} }),
  computeSla: () => ({ level: estado.nivel, elapsedHours: 30, slaHours: 24 }),
}));
vi.mock('@/features/packaging/hooks/usePackagingSlaOverrides', () => ({
  usePackagingSlaOverrides: () => ({ data: undefined }),
}));
vi.mock('@/features/packaging/services/packagingService', () => ({
  packagingService: { updateStatus: (...a: unknown[]) => updateStatus(...a) },
}));
vi.mock('@/features/packaging/components/SlaBadge', () => ({ SlaBadge: () => null }));
vi.mock('@/hooks/useKioskClaim', () => ({
  useKioskClaim: () => ({ isClaimedByOthers: false, owner: null, assume: vi.fn() }),
}));

import PackagingKioskPage from './PackagingKioskPage';

const renderizar = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <PackagingKioskPage />
      </MemoryRouter>
    </QueryClientProvider>
  );

// R2.2: liberar para envio com o SLA vencido exige motivo tambem no quiosque.
describe('PackagingKioskPage - motivo de atraso (R2.2)', () => {
  beforeEach(() => {
    updateStatus.mockReset();
    updateStatus.mockResolvedValue(undefined);
    estado.nivel = 'overdue';
  });

  it('SLA vencido: nao libera direto, abre o dialogo de motivo', () => {
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: /pronto para envio/i }));

    expect(updateStatus).not.toHaveBeenCalled();
    expect(screen.getByText(/registre o motivo do atraso/i)).toBeInTheDocument();
  });

  it('SLA vencido: so grava depois do motivo, levando delay_reason e was_overdue', async () => {
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: /pronto para envio/i }));
    fireEvent.change(screen.getByLabelText(/descrição \/ causa raiz/i), {
      target: { value: 'Faltou caixa de embalagem' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar envio/i }));

    await waitFor(() => expect(updateStatus).toHaveBeenCalledTimes(1));
    expect(updateStatus).toHaveBeenCalledWith(
      't1',
      'ready_to_ship',
      expect.objectContaining({ delay_reason: 'Faltou caixa de embalagem', was_overdue: true }),
    );
  });

  it('SLA em dia: libera direto, sem pedir motivo', async () => {
    estado.nivel = 'ok';
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: /pronto para envio/i }));

    await waitFor(() => expect(updateStatus).toHaveBeenCalledWith('t1', 'ready_to_ship', undefined));
    expect(screen.queryByText(/registre o motivo do atraso/i)).toBeNull();
  });
});
