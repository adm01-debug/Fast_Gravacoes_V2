import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const refetchMovimentos = vi.fn();
let estadoMovimentos: {
  data?: unknown[];
  isLoading: boolean;
  isError: boolean;
} = { isLoading: false, isError: false };

vi.mock('@/features/inventory/hooks/useInventory', () => ({
  useInventory: () => ({
    items: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    deleteMovement: vi.fn(),
    recordMovement: vi.fn(),
    stats: null,
    canManageItems: false,
    createItem: vi.fn(),
    isCreatingItem: false,
    updateItem: vi.fn(),
    isUpdatingItem: false,
    setItemActive: vi.fn(),
  }),
  useInventoryMovements: () => ({
    ...estadoMovimentos,
    refetch: refetchMovimentos,
  }),
}));

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    profile: null,
    isCoordinator: false,
    isManager: false,
    isAdmin: false,
  }),
}));
vi.mock('@/features/auth/hooks/useRBAC', () => ({
  useRBAC: () => ({ hasPermission: () => false }),
}));

import { InventoryHistoryTable } from './InventoryHistoryTable';
import { CurvaAbcPanel } from './CurvaAbcPanel';

/**
 * A.2.30 — a consulta de movimentacoes falhava e as duas telas mostravam o
 * resultado como se nao houvesse dado algum: o historico saia vazio e a curva
 * ABC saia toda classe C. Falha de leitura agora aparece e da para recarregar.
 */
describe('estoque — falha ao carregar movimentacoes', () => {
  beforeEach(() => {
    refetchMovimentos.mockClear();
    estadoMovimentos = { data: undefined, isLoading: false, isError: true };
  });

  it('historico mostra o erro e nao um ledger vazio', async () => {
    render(<InventoryHistoryTable />);
    expect(
      screen.getByText(/não foi possível carregar o histórico/i)
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: /tentar de novo/i })
    );
    expect(refetchMovimentos).toHaveBeenCalledTimes(1);
  });

  it('curva ABC avisa que a classificacao seria errada', async () => {
    render(<CurvaAbcPanel />);
    expect(screen.getByText(/curva abc indisponível/i)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: /tentar de novo/i })
    );
    expect(refetchMovimentos).toHaveBeenCalledTimes(1);
  });

  it('com a leitura normal, o erro nao aparece', () => {
    estadoMovimentos = { data: [], isLoading: false, isError: false };
    render(<InventoryHistoryTable />);
    expect(
      screen.queryByText(/não foi possível carregar o histórico/i)
    ).toBeNull();
  });
});
