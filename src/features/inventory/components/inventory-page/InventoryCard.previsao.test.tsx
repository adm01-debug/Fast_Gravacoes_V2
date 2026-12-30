import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InventoryCard } from './InventoryCard';
import type { InventoryItem } from '@/features/inventory/hooks/useInventory';

const base = {
  id: 'item-1',
  name: 'Caneca Branca',
  sku: 'CAN-001',
  unit: 'un',
  current_stock: 50,
  min_stock_level: 10,
  cost_per_unit: 9,
  category: null,
  location: null,
  supplier: null,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function montar(days_of_supply: number | undefined) {
  render(
    <InventoryCard
      item={{ ...base, days_of_supply } as unknown as InventoryItem}
      onMovement={vi.fn().mockResolvedValue(undefined)}
      isSelected={false}
      onSelect={vi.fn()}
      canAdjustStock
      canRecordMovement
    />,
  );
}

/**
 * O gatilho `tr_calculate_days_of_supply` grava 999 em todo item sem consumo
 * medido. O card exibia "999 dias" em verde (999 < 7 é falso) e o tooltip
 * prometia esgotamento ~2,7 anos à frente: previsão inventada na tela
 * principal de estoque.
 */
describe('InventoryCard — previsão de esgotamento', () => {
  it('trata o 999 do gatilho como sem consumo medido, não como três anos de estoque', () => {
    montar(999);

    expect(screen.getByText(/sem consumo medido/i)).toBeInTheDocument();
    expect(screen.queryByText(/999 dias/)).toBeNull();
    expect(screen.queryByText(/Calculando/i)).toBeNull();
  });

  it('continua mostrando a cobertura quando há consumo medido', () => {
    montar(5);

    expect(screen.getByText(/5 dias/)).toBeInTheDocument();
    expect(screen.queryByText(/sem consumo medido/i)).toBeNull();
  });
});
