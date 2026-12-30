import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const deleteMovement = vi.fn();

const movimentos = [
  { id: 'm-in', created_at: '2026-12-20T10:00:00Z', type: 'IN', quantity: 5, reason: 'compra', user_id: 'user-1', inventory_items: { name: 'Caixa' }, profiles: { full_name: 'Ana' } },
  { id: 'm-out', created_at: '2026-12-20T11:00:00Z', type: 'OUT', quantity: 2, reason: 'uso', user_id: 'user-1', inventory_items: { name: 'Caixa' }, profiles: { full_name: 'Ana' } },
  { id: 'm-adj', created_at: '2026-12-20T12:00:00Z', type: 'ADJUST', quantity: 7, reason: 'conferencia', user_id: 'user-1', inventory_items: { name: 'Caixa' }, profiles: { full_name: 'Ana' } },
  { id: 'm-tr', created_at: '2026-12-20T13:00:00Z', type: 'TRANSFER', quantity: 1, from_location: 'A1', to_location: 'B2', user_id: 'user-1', inventory_items: { name: 'Caixa' }, profiles: { full_name: 'Ana' } },
];

vi.mock('@/features/inventory/hooks/useInventory', () => ({
  useInventory: () => ({ deleteMovement, items: [], isLoading: false, error: null, refetch: vi.fn() }),
  useInventoryMovements: () => ({ data: movimentos, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, profile: null, isCoordinator: false, isManager: false, isAdmin: false }),
}));
vi.mock('@/features/auth/hooks/useRBAC', () => ({
  useRBAC: () => ({ hasPermission: (p: string) => p === 'inventory:delete' }),
}));

import { InventoryHistoryTable } from './InventoryHistoryTable';

/**
 * A.5.6 — o gatilho de rollback so desfaz IN e OUT. ADJUST e recusado pelo
 * banco e TRANSFER nao devolve o item ao local de origem; nesses dois casos o
 * botao de desfazer sumiu para nao prometer o que o sistema nao cumpre.
 */
describe('estoque — desfazer movimentacao (A.5.6)', () => {
  it('oferece desfazer apenas para entrada e saida', () => {
    render(<InventoryHistoryTable />);
    const botoes = screen.queryAllByRole('button', { name: 'Desfazer movimentação' });
    expect(botoes).toHaveLength(2);
  });

  it('nao oferece desfazer em ajuste nem em transferencia', () => {
    render(<InventoryHistoryTable />);
    // 4 linhas na tabela; so as duas primeiras (IN e OUT) podem ser desfeitas
    const linhas = screen.getAllByRole('row').slice(1);
    expect(linhas).toHaveLength(4);
    const comBotao = linhas.map((l) => l.querySelector('button[aria-label="Desfazer movimentação"]') !== null);
    expect(comBotao).toEqual([true, true, false, false]);
  });

  it('confirma o desfazer de uma entrada chamando o hook com o id certo', async () => {
    deleteMovement.mockResolvedValue(undefined);
    render(<InventoryHistoryTable />);
    await userEvent.click(screen.getAllByRole('button', { name: 'Desfazer movimentação' })[0]);
    await userEvent.click(screen.getByRole('button', { name: /sim, desfazer/i }));
    expect(deleteMovement).toHaveBeenCalledWith('m-in');
  });
});
