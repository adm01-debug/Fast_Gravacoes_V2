import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';

type ItemRow = Record<string, unknown>;

const checklistItems = [
  {
    id: 'item-1',
    checklist_id: 'cl-1',
    item_order: 1,
    description: 'Verificar nível de óleo',
    is_critical: true,
    requires_photo: false,
    requires_measurement: false,
    measurement_unit: null,
    min_value: null,
    max_value: null,
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'item-2',
    checklist_id: 'cl-1',
    item_order: 2,
    description: 'Trocar filtro',
    is_critical: false,
    requires_photo: false,
    requires_measurement: false,
    measurement_unit: null,
    min_value: null,
    max_value: null,
    created_at: '2026-01-01T00:00:00.000Z',
  },
];

const fake = {
  oldItemIds: ['item-1', 'item-2'],
  usedResponses: [] as { checklist_item_id: string }[],
  itemUpdateError: null as { code?: string; message: string } | null,
  deleteError: null as { code?: string; message: string } | null,
  checklistUpdateRows: [{ id: 'cl-1' }] as { id: string }[],
};

const calls = {
  inserts: [] as ItemRow[][],
  updates: [] as { id: string; row: ItemRow }[],
  deletes: [] as string[][],
};

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

// Referencia estavel: useTPM devolvendo objeto novo a cada render faria o
// efeito de sincronizacao recarregar os itens e desfazer a remocao.
const tpmData = {
  maintenanceTypes: [{ id: 'type-1', name: 'Preventiva' }],
  checklists: [
    {
      id: 'cl-1',
      maintenance_type_id: 'type-1',
      technique_id: null,
      name: 'Checklist: Preventiva',
      description: null,
      version: 3,
      is_active: true,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      items: checklistItems,
    },
  ],
  machines: [],
};

vi.mock('@/features/maintenance/hooks/useTPM', () => ({
  useTPM: () => tpmData,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value: string;
    onValueChange: (v: string) => void;
    children: React.ReactNode;
  }) => (
    // aria-label no stub: sem ele o jsx-a11y/control-has-associated-label emite
    // warning e o gate do CI roda com --max-warnings 0.
    <select
      aria-label="Seleção (stub de teste)"
      data-testid="select"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      <option value="">Selecione</option>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: React.PropsWithChildren) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'maintenance_item_responses') {
        return {
          select: () => ({
            in: async () => ({ data: fake.usedResponses, error: null }),
          }),
        };
      }
      if (table === 'maintenance_checklists') {
        return {
          update: () => ({
            eq: () => ({
              select: async () => ({ data: fake.checklistUpdateRows, error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({
            data: fake.oldItemIds.map((id) => ({ id })),
            error: null,
          }),
        }),
        update: (row: ItemRow) => ({
          eq: async (_column: string, id: string) => {
            calls.updates.push({ id, row });
            return { error: fake.itemUpdateError };
          },
        }),
        insert: async (rows: ItemRow[]) => {
          calls.inserts.push(rows);
          return { error: null };
        },
        delete: () => ({
          in: async (_column: string, ids: string[]) => {
            calls.deletes.push(ids);
            return { error: fake.deleteError };
          },
        }),
      };
    },
  },
}));

import { ChecklistManager } from './ChecklistManager';

/** Seleciona o tipo de manutenção, remove "Trocar filtro" e salva. */
const salvarSemOSegundoItem = async () => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ChecklistManager />
    </QueryClientProvider>,
  );

  fireEvent.change(screen.getAllByTestId('select')[0], { target: { value: 'type-1' } });

  const segundoItem = await screen.findByDisplayValue('Trocar filtro');
  const cartao = segundoItem.closest('div.p-4') as HTMLElement;
  fireEvent.click(cartao.querySelector('button') as HTMLButtonElement);
  expect(screen.queryByDisplayValue('Trocar filtro')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: /Salvar Checklist/i }));
};

describe('ChecklistManager — salvar nova versão de checklist já usado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calls.inserts = [];
    calls.updates = [];
    calls.deletes = [];
    fake.oldItemIds = ['item-1', 'item-2'];
    fake.usedResponses = [];
    fake.itemUpdateError = null;
    fake.deleteError = null;
    fake.checklistUpdateRows = [{ id: 'cl-1' }];
  });

  it('delete recusado com 23503 mostra a causa e não duplica os itens', async () => {
    fake.deleteError = { code: '23503', message: 'violates foreign key constraint' };

    await salvarSemOSegundoItem();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Não foi possível remover item já usado em execução de manutenção',
      ),
    );
    // O item mantido foi atualizado pelo id, nunca reinserido.
    expect(calls.inserts).toEqual([]);
    expect(calls.updates.map((c) => c.id)).toEqual(['item-1']);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('item com resposta registrada não entra no delete e o checklist salva', async () => {
    fake.usedResponses = [{ checklist_item_id: 'item-2' }];

    await salvarSemOSegundoItem();

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(calls.deletes).toEqual([]);
    expect(calls.inserts).toEqual([]);
    expect(calls.updates.map((c) => c.id)).toEqual(['item-1']);
    expect(toast.warning).toHaveBeenCalledWith(
      '1 item(ns) já usado(s) em execução foram mantidos no checklist',
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('item sem resposta é apagado normalmente', async () => {
    await salvarSemOSegundoItem();

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(calls.deletes).toEqual([['item-2']]);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  // RLS que barra UPDATE nao devolve erro: a linha so nao casa com a policy.
  it('gestor cujo UPDATE afeta zero linhas não recebe sucesso falso', async () => {
    fake.checklistUpdateRows = [];

    await salvarSemOSegundoItem();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Seu perfil não pode editar checklist (apenas coordenador)',
      ),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('perfil sem permissão (42501) recebe mensagem de perfil, não "Erro ao salvar"', async () => {
    fake.itemUpdateError = { code: '42501', message: 'permission denied' };

    await salvarSemOSegundoItem();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Seu perfil não pode editar checklist (apenas coordenador)',
      ),
    );
    expect(toast.error).not.toHaveBeenCalledWith('Erro ao salvar checklist');
  });
});
