import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuditFilters } from './AuditFilters';

describe('AuditFilters — entidades', () => {
  // O jsdom nao implementa as APIs de ponteiro que o Radix Select usa para abrir
  // a lista; sem isso os itens de entidade nunca renderizam.
  beforeAll(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });

  it('oferece todas as entidades que o audit_log grava e envia o nome da tabela', async () => {
    const onChange = vi.fn();
    render(<AuditFilters filters={{ limit: 100 }} onChange={onChange} />);

    fireEvent.pointerDown(screen.getByLabelText('Entidade'), {
      button: 0,
      ctrlKey: false,
      pointerType: 'mouse',
    });

    // Gravadas pelo audit_trigger_func, audit_logistics_changes e log_role_changes
    // e ausentes da lista antiga (jobs/lot_components/lot_quality_inspections).
    await waitFor(() => expect(screen.getByText('Defeitos de embalagem')).toBeInTheDocument());
    expect(screen.getByText('Tarefas de embalagem')).toBeInTheDocument();
    expect(screen.getByText('Checklist de embalagem')).toBeInTheDocument();
    expect(screen.getByText('Envios')).toBeInTheDocument();
    expect(screen.getByText('Transportadoras')).toBeInTheDocument();
    expect(screen.getByText('Papéis de usuário')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Defeitos de embalagem'));
    expect(onChange).toHaveBeenCalledWith({ limit: 100, entityType: 'packaging_defects' });
  });
});
