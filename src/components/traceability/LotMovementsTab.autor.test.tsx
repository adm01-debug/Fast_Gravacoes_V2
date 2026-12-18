import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

const addMovementMutate = vi.fn();
vi.mock('@/features/inventory', () => ({
  useTraceabilityMutations: () => ({
    addMovement: { mutate: (...a: unknown[]) => addMovementMutate(...a), isPending: false },
  }),
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    profile: { id: 'user-1', full_name: 'Maria Souza', avatar_url: null, phone: null },
  }),
}));

import { LotMovementsTab } from './LotMovementsTab';
import type { ProductionLot } from '@/features/inventory';

const lot = {
  id: 'lot-1',
  lot_number: 'L-001',
  job_id: null,
  product_name: 'Caneca',
  quantity: 10,
  produced_quantity: 10,
  status: 'in_production',
  production_date: '2026-12-01',
  expiration_date: null,
  notes: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
} as ProductionLot;

describe('LotMovementsTab — responsável da movimentação', () => {
  beforeEach(() => vi.clearAllMocks());

  it('envia performed_by e performed_by_name do usuário logado ao registrar', async () => {
    render(<LotMovementsTab lot={lot} movements={[]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    const botoes = screen.getAllByRole('button', { name: 'Registrar' });
    fireEvent.click(botoes[botoes.length - 1]);

    expect(addMovementMutate).toHaveBeenCalledTimes(1);
    expect(addMovementMutate.mock.calls[0][0]).toMatchObject({
      lot_id: 'lot-1',
      performed_by: 'user-1',
      performed_by_name: 'Maria Souza',
    });
  });
});
