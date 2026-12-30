import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const { navigateMock, confirmMock, operatorsEnabledMock } = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  confirmMock: vi.fn((fn: () => void) => fn()),
  operatorsEnabledMock: vi.fn(),
}));

const productionState: Record<string, unknown> = {};
const authState: Record<string, unknown> = {};

vi.mock('react-router-dom', () => ({ useNavigate: () => navigateMock }));

vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyGuard: () => ({ confirmIfDirty: confirmMock }),
}));

vi.mock('@/features/inventory', () => ({
  useInventory: () => ({ items: [] }),
}));

vi.mock('@/features/production', () => ({
  useOperatorDashboardData: () => productionState,
  useOperators: (options?: { enabled?: boolean }) => {
    operatorsEnabledMock(options);
    return { data: [{ user_id: 'op-1', full_name: 'Ana Souza', phone: '11999998888', is_active: true, role: 'operator' }] };
  },
}));

vi.mock('@/features/auth', () => ({ useAuth: () => authState }));

import { useCommandEntities } from './useCommandEntities';

describe('useCommandEntities — operadores na busca (A.18.144)', () => {
  beforeEach(() => {
    navigateMock.mockClear();
    operatorsEnabledMock.mockClear();
    productionState.machines = [];
    productionState.jobs = [];
    authState.role = 'coordinator';
  });

  it('acha o operador pelo nome e abre a ficha dele', () => {
    const { result } = renderHook(() => useCommandEntities('ana', vi.fn()));
    const operador = result.current.find((c) => c.id === 'entity-op-op-1');
    expect(operador?.name).toBe('Ana Souza');
    operador?.action();
    expect(navigateMock).toHaveBeenCalledWith('/operators?focus=op-1');
  });

  it('para o operador logado a lista de operadores nem carrega', () => {
    authState.role = 'operator';
    const { result } = renderHook(() => useCommandEntities('ana', vi.fn()));
    expect(result.current.some((c) => c.id.startsWith('entity-op-'))).toBe(false);
    expect(operatorsEnabledMock).toHaveBeenCalledWith({ enabled: false });
  });

  it('so busca operador com 2 ou mais letras', () => {
    const { result } = renderHook(() => useCommandEntities('a', vi.fn()));
    expect(result.current.some((c) => c.id.startsWith('entity-op-'))).toBe(false);
    expect(operatorsEnabledMock).toHaveBeenCalledWith({ enabled: false });
  });
});
