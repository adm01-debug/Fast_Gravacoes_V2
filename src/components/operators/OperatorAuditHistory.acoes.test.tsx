import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// A acao 'profile_updated' e aceita pelo CHECK operator_status_audit_action_check
// e ja foi gravada pela migration 20261205100000. A tela so conhecia 3 acoes e
// caia em `undefined.icon`, levando o historico inteiro a tela branca.

const entradas = [
  {
    id: 'a-1',
    operator_id: 'op-1',
    operator_name: 'Ana Operadora',
    action: 'activated',
    performed_by: 'g-1',
    performed_by_name: 'Gestor',
    reason: null,
    created_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 'a-2',
    operator_id: 'op-2',
    operator_name: 'Bruno Operador',
    action: 'profile_updated',
    performed_by: 'g-1',
    performed_by_name: 'Gestor',
    reason: 'Telefone corrigido',
    created_at: '2026-12-02T10:00:00Z',
  },
  {
    id: 'a-3',
    operator_id: 'op-3',
    operator_name: 'Carla Operadora',
    action: 'acao_futura',
    performed_by: 'g-1',
    performed_by_name: 'Gestor',
    reason: null,
    created_at: '2026-12-03T10:00:00Z',
  },
];

vi.mock('@/features/production', () => ({
  useOperatorAudit: () => ({ data: entradas, isLoading: false }),
}));

import { OperatorAuditHistory } from './OperatorAuditHistory';

describe('OperatorAuditHistory', () => {
  beforeEach(() => {
    // jsdom nao implementa estas APIs do pointer; o Radix Select as chama ao abrir.
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.releasePointerCapture = () => undefined;
    Element.prototype.scrollIntoView = () => undefined;
  });

  it('nao quebra com profile_updated e mostra o rotulo em portugues', () => {
    render(<OperatorAuditHistory />);

    expect(screen.getByText('Perfil atualizado')).toBeInTheDocument();
    // As demais linhas continuam visiveis: a tela nao caiu.
    expect(screen.getByText('Ana Operadora')).toBeInTheDocument();
    expect(screen.getByText('Bruno Operador')).toBeInTheDocument();
  });

  it('acao desconhecida no futuro aparece crua em vez de derrubar a tela', () => {
    render(<OperatorAuditHistory />);

    expect(screen.getByText('acao_futura')).toBeInTheDocument();
    expect(screen.getByText('Carla Operadora')).toBeInTheDocument();
  });

  it('o filtro de acao oferece Perfis atualizados', async () => {
    const user = userEvent.setup();
    render(<OperatorAuditHistory />);

    await user.click(screen.getByLabelText('Filtrar histórico por ação'));
    await user.click(await screen.findByRole('option', { name: 'Perfis atualizados' }));

    expect(screen.getByText('Bruno Operador')).toBeInTheDocument();
    expect(screen.queryByText('Ana Operadora')).not.toBeInTheDocument();
  });

  it('o CSV exporta a acao profile_updated sem estourar', async () => {
    const criar = vi.fn((_blob: Blob) => 'blob:csv');
    Object.assign(URL, { createObjectURL: criar });
    const user = userEvent.setup();
    render(<OperatorAuditHistory />);

    await user.click(screen.getByRole('button', { name: /Exportar CSV/ }));

    expect(criar).toHaveBeenCalledTimes(1);
    await expect(criar.mock.calls[0][0].text()).resolves.toContain('Perfil atualizado');
  });
});
