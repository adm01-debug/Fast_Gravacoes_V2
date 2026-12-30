import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import type { ChecklistItem } from '../hooks/usePackagingChecklist';

const mocks = vi.hoisted(() => ({
  itemsQuery: vi.fn(),
  saveMutate: vi.fn(),
  deactivateMutate: vi.fn(),
  rbac: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a: unknown[]) => mocks.toastError(...a),
    success: (...a: unknown[]) => mocks.toastSuccess(...a),
  },
}));

vi.mock('../hooks/usePackagingChecklistItems', () => ({
  usePackagingChecklistItems: () => mocks.itemsQuery(),
  usePackagingChecklistItemMutations: () => ({
    save: { mutate: mocks.saveMutate, isPending: false },
    deactivate: { mutate: mocks.deactivateMutate, isPending: false },
  }),
}));

vi.mock('@/features/auth', () => ({
  useRBAC: () => mocks.rbac(),
}));

import { PackagingChecklistItemsManager } from './PackagingChecklistItemsManager';

function item(over: Partial<ChecklistItem> = {}): ChecklistItem {
  return {
    id: 'item-1',
    label: 'Conferir quantidade',
    description: null,
    is_required: true,
    item_order: 1,
    is_active: true,
    ...over,
  };
}

function queryState(over: Record<string, unknown> = {}) {
  return {
    data: [] as ChecklistItem[],
    isLoading: false,
    isError: false,
    error: null,
    refetch: mocks.refetch,
    ...over,
  };
}

describe('PackagingChecklistItemsManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rbac.mockReturnValue({ isCoordinator: true, isManager: false });
    mocks.itemsQuery.mockReturnValue(queryState());
  });

  it('não envia item sem texto e avisa o usuário', () => {
    render(<PackagingChecklistItemsManager />);

    fireEvent.click(screen.getByRole('button', { name: /criar item/i }));

    expect(mocks.saveMutate).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith('Informe o texto do item de conferência.');
  });

  it('cria item obrigatório e ativo com o texto digitado', () => {
    render(<PackagingChecklistItemsManager />);

    fireEvent.change(screen.getByLabelText('Item'), {
      target: { value: 'Conferir etiqueta' },
    });
    fireEvent.click(screen.getByRole('button', { name: /criar item/i }));

    expect(mocks.saveMutate).toHaveBeenCalledTimes(1);
    expect(mocks.saveMutate.mock.calls[0][0]).toMatchObject({
      label: 'Conferir etiqueta',
      is_required: true,
      is_active: true,
    });
    expect(mocks.saveMutate.mock.calls[0][0].id).toBeUndefined();
  });

  it('edita o item existente ao clicar na linha, mandando o id', () => {
    mocks.itemsQuery.mockReturnValue(queryState({ data: [item({ label: 'Conferir lacre' })] }));

    render(<PackagingChecklistItemsManager />);
    fireEvent.click(screen.getByText('Conferir lacre'));

    expect(screen.getByText(/editar item de conferência/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(mocks.saveMutate.mock.calls[0][0]).toMatchObject({
      id: 'item-1',
      label: 'Conferir lacre',
    });
  });

  it('desativa por baixa lógica sem abrir a edição da linha', () => {
    mocks.itemsQuery.mockReturnValue(queryState({ data: [item()] }));

    render(<PackagingChecklistItemsManager />);
    fireEvent.click(screen.getByRole('button', { name: /desativar conferir quantidade/i }));

    expect(mocks.deactivateMutate).toHaveBeenCalledTimes(1);
    expect(mocks.deactivateMutate.mock.calls[0][0]).toBe('item-1');
    expect(screen.queryByText(/editar item de conferência/i)).toBeNull();
  });

  it('avisa que a trava segue inativa quando nenhum item obrigatório está ativo', () => {
    mocks.itemsQuery.mockReturnValue(
      queryState({ data: [item({ is_required: false }), item({ id: 'item-2', is_active: false })] }),
    );

    render(<PackagingChecklistItemsManager />);

    expect(screen.getByText(/trava de envio segue inativa/i)).toBeTruthy();
  });

  it('mostra erro de leitura com botão de nova tentativa', () => {
    mocks.itemsQuery.mockReturnValue(
      queryState({ isError: true, error: new Error('rls denied'), data: undefined }),
    );

    render(<PackagingChecklistItemsManager />);

    expect(screen.getByText(/rls denied/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(mocks.refetch).toHaveBeenCalled();
  });

  it('sem a permissão da policy, não deixa salvar nem desativar', () => {
    mocks.rbac.mockReturnValue({ isCoordinator: false, isManager: false });
    mocks.itemsQuery.mockReturnValue(queryState({ data: [item()] }));

    render(<PackagingChecklistItemsManager />);

    expect(screen.getByRole('button', { name: /criar item/i })).toHaveProperty('disabled', true);
    expect(
      screen.getByRole('button', { name: /desativar conferir quantidade/i }),
    ).toHaveProperty('disabled', true);
  });
});
