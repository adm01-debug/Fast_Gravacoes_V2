import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EditorTipsSection } from './EditorTipsSection';
import { ConfirmationProvider } from '@/contexts/ConfirmationContext';

const DICAS = [
  { id: 't1', technical_sheet_id: 's1', tip_type: 'tip' as const, content: 'Usar lamina nova' },
];

describe('EditorTipsSection — edicao de dica (A.12.1)', () => {
  it('corrige o texto da dica no lugar de remover e recriar', () => {
    const onUpdate = vi.fn();
    render(
      <EditorTipsSection
        tips={DICAS}
        sheetId="s1"
        onAdd={vi.fn()}
        onUpdate={onUpdate}
        onDelete={vi.fn()}
        isAdding={false}
      />,
        { wrapper: ConfirmationProvider },
    );

    fireEvent.click(screen.getByRole('button', { name: /Editar dica: Usar lamina nova/i }));
    fireEvent.change(screen.getByLabelText(/Conteúdo da dica em edição/i), {
      target: { value: 'Usar lamina 45 graus' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar dica/i }));

    expect(onUpdate).toHaveBeenCalledWith({ id: 't1', tip_type: 'tip', content: 'Usar lamina 45 graus' });
  });

  it('nao salva dica vazia', () => {
    const onUpdate = vi.fn();
    render(
      <EditorTipsSection
        tips={DICAS}
        sheetId="s1"
        onAdd={vi.fn()}
        onUpdate={onUpdate}
        onDelete={vi.fn()}
        isAdding={false}
      />,
        { wrapper: ConfirmationProvider },
    );

    fireEvent.click(screen.getByRole('button', { name: /Editar dica: Usar lamina nova/i }));
    fireEvent.change(screen.getByLabelText(/Conteúdo da dica em edição/i), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar dica/i }));

    expect(onUpdate).not.toHaveBeenCalled();
  });
});
