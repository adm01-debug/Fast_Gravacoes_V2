import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/features/inventory', () => ({ useInventory: () => ({ items: [] }) }));

import { EditorMaterialsSection } from './EditorMaterialsSection';
import { ConfirmationProvider } from '@/contexts/ConfirmationContext';

const MATERIAIS = [
  {
    id: 'm1',
    technical_sheet_id: 's1',
    name: 'Vinil',
    specification: 'Brilhante',
    quantity: '10 m',
    notes: null,
    inventory_item_id: 'inv-1',
  },
];

describe('EditorMaterialsSection — edicao de material (A.12.1)', () => {
  it('salva nome, quantidade e vinculo de estoque sem remover o material', () => {
    const onUpdate = vi.fn();
    render(
      <EditorMaterialsSection
        materials={MATERIAIS}
        sheetId="s1"
        onAdd={vi.fn()}
        onUpdate={onUpdate}
        onDelete={vi.fn()}
        isAdding={false}
      />,
        { wrapper: ConfirmationProvider },
    );

    fireEvent.click(screen.getByRole('button', { name: /Editar material Vinil/i }));
    fireEvent.change(screen.getByLabelText(/Nome do material em edição/i), { target: { value: 'Vinil Brilho' } });
    fireEvent.change(screen.getByLabelText(/Quantidade em edição/i), { target: { value: '12 m' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar material/i }));

    expect(onUpdate).toHaveBeenCalledWith({
      id: 'm1',
      name: 'Vinil Brilho',
      specification: 'Brilhante',
      quantity: '12 m',
      notes: null,
      inventory_item_id: 'inv-1',
    });
    expect(screen.queryByText(/Editando material/i)).toBeNull();
  });
});
