import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InventoryCard } from './InventoryCard';
import type { InventoryItem } from '@/features/inventory/hooks/useInventory';

const item: InventoryItem = {
  id: 'item-1',
  name: 'Tinta Premium',
  sku: 'TIN-001',
  unit: 'kg',
  current_stock: 10,
  min_stock_level: 2,
  days_of_supply: 5,
  cost_per_unit: 30,
  category: null,
  location: null,
  supplier: null,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
} as unknown as InventoryItem;

function montar(onMovement = vi.fn().mockResolvedValue(undefined)) {
  render(
    <InventoryCard
      item={item}
      onMovement={onMovement}
      isSelected={false}
      onSelect={vi.fn()}
      canAdjustStock
      canRecordMovement
    />,
  );
  return { onMovement };
}

/**
 * AT.5 — quantidade negativa invertia o sentido do movimento: "saída" de -5
 * virava entrada e o saldo subia.
 */
describe('InventoryCard — quantidade do movimento', () => {
  it('recusa quantidade negativa e não grava movimento', async () => {
    const { onMovement } = montar();
    await userEvent.click(screen.getByRole('button', { name: /saída/i }));
    const campo = screen.getByLabelText(/quantidade/i);
    await userEvent.clear(campo);
    await userEvent.type(campo, '-5');
    await userEvent.click(screen.getByRole('button', { name: /confirmar movimentação/i }));

    // Sem Toaster montado neste teste o toast não renderiza; o contrato que
    // importa é: nada foi gravado e o diálogo continua aberto para corrigir.
    expect(onMovement).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /confirmar movimentação/i })).toBeInTheDocument();
  });

  it('grava saída válida com a quantidade em número', async () => {
    const { onMovement } = montar();
    await userEvent.click(screen.getByRole('button', { name: /saída/i }));
    const campo = screen.getByLabelText(/quantidade/i);
    await userEvent.clear(campo);
    await userEvent.type(campo, '4');
    await userEvent.click(screen.getByRole('button', { name: /confirmar movimentação/i }));

    expect(onMovement).toHaveBeenCalledWith(expect.objectContaining({ type: 'OUT', quantity: 4 }));
  });
});
