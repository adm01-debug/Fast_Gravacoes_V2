import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { PackagingChecklistPanel } from './PackagingChecklistPanel';
import type { MergedChecklistItem } from '../hooks/usePackagingChecklist';

const mocks = vi.hoisted(() => ({
  checklist: vi.fn(),
  rbac: vi.fn(),
}));

vi.mock('../hooks/usePackagingChecklist', () => ({
  usePackagingChecklist: (...args: unknown[]) => mocks.checklist(...args),
}));

vi.mock('@/features/auth', () => ({
  useRBAC: () => mocks.rbac(),
}));

vi.mock('./PackagingChecklistItemsManager', () => ({
  PackagingChecklistItemsManager: () => React.createElement('div', null, 'gerenciador'),
}));

function item(over: Partial<MergedChecklistItem> = {}): MergedChecklistItem {
  return {
    id: 'item-1',
    label: 'Conferir quantidade',
    description: null,
    is_required: true,
    item_order: 1,
    is_active: true,
    is_checked: false,
    notes: null,
    checked_at: null,
    row_id: null,
    ...over,
  };
}

function checklistState(items: MergedChecklistItem[], isLoading = false) {
  const requiredMissing = items.filter((i) => i.is_required && !i.is_checked).length;
  return {
    items,
    isLoading,
    total: items.length,
    done: items.filter((i) => i.is_checked).length,
    requiredMissing,
    canShip: requiredMissing === 0 && items.length > 0,
    toggle: { mutate: vi.fn(), isPending: false },
  };
}

describe('PackagingChecklistPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rbac.mockReturnValue({ isCoordinator: false, isManager: false });
    mocks.checklist.mockReturnValue(checklistState([item()]));
  });

  it('oferece o cadastro de itens para coordenador', () => {
    mocks.rbac.mockReturnValue({ isCoordinator: true, isManager: false });

    render(<PackagingChecklistPanel taskId="task-1" />);

    expect(screen.getByRole('button', { name: /cadastrar itens/i })).toBeTruthy();
  });

  it('oferece o cadastro de itens para gerente', () => {
    mocks.rbac.mockReturnValue({ isCoordinator: false, isManager: true });

    render(<PackagingChecklistPanel taskId="task-1" />);

    expect(screen.getByRole('button', { name: /cadastrar itens/i })).toBeTruthy();
  });

  it('esconde o cadastro de quem a policy não autoriza', () => {
    render(<PackagingChecklistPanel taskId="task-1" />);

    expect(screen.queryByRole('button', { name: /cadastrar itens/i })).toBeNull();
    expect(screen.getByText(/Conferir quantidade/)).toBeTruthy();
  });

  it('com catálogo vazio, avisa que a trava não vale e ainda oferece o cadastro', () => {
    mocks.rbac.mockReturnValue({ isCoordinator: true, isManager: false });
    mocks.checklist.mockReturnValue(checklistState([]));

    render(<PackagingChecklistPanel taskId="task-1" />);

    expect(screen.getByText(/não é bloqueada/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /cadastrar itens/i })).toBeTruthy();
  });

  it('com catálogo vazio e sem permissão, não mostra o cadastro', () => {
    mocks.checklist.mockReturnValue(checklistState([]));

    render(<PackagingChecklistPanel taskId="task-1" />);

    expect(screen.getByText(/não é bloqueada/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /cadastrar itens/i })).toBeNull();
  });

  it('enquanto carrega, não mostra o cadastro', () => {
    mocks.rbac.mockReturnValue({ isCoordinator: true, isManager: false });
    mocks.checklist.mockReturnValue(checklistState([], true));

    render(<PackagingChecklistPanel taskId="task-1" />);

    expect(screen.queryByRole('button', { name: /cadastrar itens/i })).toBeNull();
  });
});
