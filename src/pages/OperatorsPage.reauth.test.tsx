import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const { requireReauthMock, removeOperatorMock, toggleActiveMock } = vi.hoisted(() => ({
  requireReauthMock: vi.fn(),
  removeOperatorMock: vi.fn(),
  toggleActiveMock: vi.fn(),
}));

const operador = {
  user_id: 'u-op-1',
  full_name: 'Operador Teste',
  is_active: true,
};

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/operators', search: '', hash: '', state: null, key: 'k' }),
<<<<<<< HEAD
  // A.18.46: a aba vive em ?tab=, entao a tela usa useSearchParams.
  useSearchParams: () => [new URLSearchParams(''), vi.fn()],
=======
  // A.18.45: a aba da pagina vive em ?tab= (useTabParam).
  useSearchParams: () => [new URLSearchParams(), () => {}],
>>>>>>> 9311c2eeb8 (feat(nav): aba de operadores e logistica passa a viver na URL (A.18.45))
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));

vi.mock('@/contexts/ReauthContext', () => ({
  useReauth: () => ({ requireReauth: requireReauthMock }),
}));

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/layout/PageHeader', () => ({ PageHeader: () => null }));

vi.mock('@/components/navigation/FavoritesManager', () => ({
  FavoriteButton: () => null,
  FavoritesDropdown: () => null,
}));

vi.mock('@/hooks/use-filter-params', () => ({
  useFilterParams: () => ({
    valores: { q: '', maquina: 'all', status: 'all' },
    setFiltro: vi.fn(),
    limpar: vi.fn(),
  }),
}));

vi.mock('@/hooks/useDeepLinkFlag', () => ({ useDeepLinkFlag: () => false }));

vi.mock('@/features/production', () => ({
  useOperators: () => ({
    data: [operador],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    removeOperator: removeOperatorMock,
    isRemoving: false,
    toggleActive: toggleActiveMock,
    isToggling: false,
  }),
  useOperatorPresence: () => ({ isOnline: () => true, getLastSeen: () => undefined }),
  useOperatorMachines: () => ({ assignments: [] }),
}));

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({ machines: [], error: null, refetchAll: vi.fn() }),
}));

vi.mock('@/features/admin/hooks/useMfaStatus', () => ({
  useMfaStatus: () => ({ canRead: false, statusByUser: new Map(), isLoading: false, error: null }),
}));

// Cartao e modais pesados nao participam do teste: o alvo e o in?lucro
// dos dialogos de confirmacao com a reautentica??o.
vi.mock('@/components/operators/OperatorCard', () => ({
  OperatorCard: ({ onRemove, onToggle }: { onRemove: () => void; onToggle: () => void }) => (
    <div>
      <button type="button" onClick={onToggle}>toggle-op</button>
      <button type="button" onClick={onRemove}>remove-op</button>
    </div>
  ),
}));
vi.mock('@/components/operators/SkillsMatrix', () => ({ SkillsMatrix: () => null }));
vi.mock('@/components/operators/OperatorLeaderboard', () => ({ OperatorLeaderboard: () => null }));
vi.mock('@/components/operators/OperatorSkillsModal', () => ({ OperatorSkillsModal: () => null }));
vi.mock('@/components/operators/OperatorQRBadgeDialog', () => ({ OperatorQRBadgeDialog: () => null }));
vi.mock('@/components/operators/OperatorDetailsDialog', () => ({ OperatorDetailsDialog: () => null }));
vi.mock('@/components/operators/OperatorAuditHistory', () => ({ OperatorAuditHistory: () => null }));
vi.mock('@/components/operators/MachineAssignmentModal', () => ({ MachineAssignmentModal: () => null }));
vi.mock('@/components/operators/CreateOperatorModal', () => ({ CreateOperatorModal: () => null }));
vi.mock('@/components/operators/EditOperatorModal', () => ({ EditOperatorModal: () => null }));

import OperatorsPage from './OperatorsPage';

beforeEach(() => {
  requireReauthMock.mockReset();
  removeOperatorMock.mockReset();
  toggleActiveMock.mockReset();
});

describe('OperatorsPage - reautenticacao nas a??es sensiveis (A.15.5)', () => {
  it('remover operador passa pela reautenticacao antes de executar', async () => {
    let pendente: (() => void) | null = null;
    requireReauthMock.mockImplementation((_acao: string, cb: () => void) => {
      pendente = cb;
    });

    render(<OperatorsPage />);
    fireEvent.click(await screen.findByText('remove-op'));
    fireEvent.click(await screen.findByRole('button', { name: 'Remover operador' }));

    await waitFor(() => expect(requireReauthMock).toHaveBeenCalledTimes(1));
    expect(requireReauthMock.mock.calls[0][0]).toBe('manage_users');
    expect(removeOperatorMock).not.toHaveBeenCalled();

    pendente!();
    expect(removeOperatorMock).toHaveBeenCalledWith({
      operatorId: 'u-op-1',
      operatorName: 'Operador Teste',
      reason: '',
    });
  });

  it('desativar operador passa pela reautenticacao antes de executar', async () => {
    let pendente: (() => void) | null = null;
    requireReauthMock.mockImplementation((_acao: string, cb: () => void) => {
      pendente = cb;
    });

    render(<OperatorsPage />);
    fireEvent.click(await screen.findByText('toggle-op'));
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar' }));

    await waitFor(() => expect(requireReauthMock).toHaveBeenCalledTimes(1));
    expect(requireReauthMock.mock.calls[0][0]).toBe('manage_users');
    expect(toggleActiveMock).not.toHaveBeenCalled();

    pendente!();
    expect(toggleActiveMock).toHaveBeenCalledWith({
      operatorId: 'u-op-1',
      operatorName: 'Operador Teste',
      isActive: false,
      reason: '',
    });
  });

  it('com reautenticacao recente a remo??o roda direto', async () => {
    requireReauthMock.mockImplementation((_acao: string, cb: () => void) => cb());

    render(<OperatorsPage />);
    fireEvent.click(await screen.findByText('remove-op'));
    fireEvent.click(await screen.findByRole('button', { name: 'Remover operador' }));

    await waitFor(() => expect(removeOperatorMock).toHaveBeenCalledTimes(1));
  });
});
