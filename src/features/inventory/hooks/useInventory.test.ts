import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/features/auth', () => ({
  useAuth: vi.fn(),
  useRBAC: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    functions: { invoke: vi.fn() },
  },
}));

import { useInventory, useInventoryMovements, InventoryMovement } from './useInventory';
import { supabase } from '@/integrations/supabase/client';
import { useAuth, useRBAC } from '@/features/auth';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

const authedUser = { id: 'user-1' };

interface FromOptions {
  items?: unknown[];
  movements?: unknown[];
  movementsError?: unknown;
  stockCheck?: { current_stock: number; name: string } | null;
  stockCheckError?: unknown;
  insertResult?: { data?: unknown; error?: unknown };
  itemInsertResult?: { data?: unknown; error?: unknown };
  itemUpdateResult?: { data?: unknown; error?: unknown };
  insertBulkError?: unknown;
  deleteError?: unknown;
  /** Linha devolvida pelo `.delete().eq().select().maybeSingle()`. */
  deleteResult?: { data: unknown; error: unknown };
  /** Retorno da RPC `transfer_inventory_items` (quantos itens mudaram). */
  rpcResult?: { data?: unknown; error?: unknown };
  updateInError?: unknown;
}

/**
 * Builds a `supabase.from` mock that understands every real query shape used
 * by `useInventory`/`useInventoryMovements`, dispatching on table name and
 * (for `inventory_items`) on the requested columns — mirroring the two
 * distinct `.select()` call sites in the hook (item list vs. stock check).
 */
function mockSupabaseFrom(opts: FromOptions = {}) {
  // inventory_items
  const listRange = vi.fn().mockResolvedValue({ data: opts.items ?? [], error: null });
  // O hook encadeia .order('name').order('id') antes de .range() — o objeto
  // precisa ser auto-referente para suportar N orders seguidos.
  const listChain: { order: Mock; range: Mock } = { order: vi.fn(() => listChain), range: listRange };
  const listOrder = listChain.order;
  const stockSingle = vi.fn().mockResolvedValue({
    data: opts.stockCheck ?? null,
    error: opts.stockCheckError ?? null,
  });
  const stockEq = vi.fn(() => ({ single: stockSingle }));
  const itemsSelect = vi.fn((columns?: string) => {
    if (typeof columns === 'string' && columns.includes('current_stock')) {
      return { eq: stockEq };
    }
    return { order: listOrder };
  });
  const itemsUpdateIn = vi.fn().mockResolvedValue({ error: opts.updateInError ?? null });
  // Etapa 281: update do catalogo usa .eq(id).select('id').maybeSingle(); a
  // transferencia (etapa anterior) usa .in(ids). O mesmo mock atende os dois.
  const itemUpdateMaybeSingle = vi.fn().mockResolvedValue(
    opts.itemUpdateResult ?? { data: { id: 'item-1' }, error: null },
  );
  const itemUpdateSelect = vi.fn(() => ({ maybeSingle: itemUpdateMaybeSingle }));
  const itemsUpdateEq = vi.fn(() => ({ select: itemUpdateSelect }));
  const itemsUpdate = vi.fn((_values: Record<string, unknown>) => ({ in: itemsUpdateIn, eq: itemsUpdateEq }));
  // Etapa 280: insert do catalogo exige o id de volta (.select().maybeSingle()).
  const itemInsertMaybeSingle = vi.fn().mockResolvedValue(
    opts.itemInsertResult ?? { data: { id: 'item-novo' }, error: null },
  );
  const itemInsertSelect = vi.fn(() => ({ maybeSingle: itemInsertMaybeSingle }));
  const itemsInsert = vi.fn((_rows: Array<Record<string, unknown>>) => ({ select: itemInsertSelect }));

  // inventory_movements
  const movementsEq = vi.fn().mockResolvedValue({ data: opts.movements ?? [], error: opts.movementsError ?? null });
  const movementsOrderReturn: Record<string, unknown> & { eq: typeof movementsEq } = {
    data: opts.movements ?? [],
    error: opts.movementsError ?? null,
    eq: movementsEq,
  };
  const movementsOrder = vi.fn(() => movementsOrderReturn);
  const movementsSelect = vi.fn(() => ({ order: movementsOrder }));

  const insertSingle = vi.fn().mockResolvedValue(opts.insertResult ?? { data: { id: 'mv-x' }, error: null });
  const insertSelect = vi.fn(() => ({ single: insertSingle }));
  const movementsInsert = vi.fn(() => ({
    select: insertSelect,
    error: opts.insertBulkError ?? null,
    data: null,
  }));

  // Desfazer movimentacao passou a exigir a linha de volta: sem isso um delete
  // barrado pela policy voltava sem erro e a tela confirmava o rollback.
  const deleteMaybeSingle = vi.fn().mockResolvedValue(
    opts.deleteResult ?? { data: { id: 'mov-123' }, error: opts.deleteError ?? null },
  );
  const deleteSelect = vi.fn(() => ({ maybeSingle: deleteMaybeSingle }));
  const deleteEq = vi.fn(() => ({ select: deleteSelect }));
  const movementsDelete = vi.fn(() => ({ eq: deleteEq }));

  // F-150: a transferencia inteira acontece na RPC transacional.
  const rpc = vi.fn().mockResolvedValue(opts.rpcResult ?? { data: 2, error: null });
  (supabase.rpc as unknown as Mock).mockImplementation(rpc);

  (supabase.from as unknown as Mock).mockImplementation((table: string) => {
    if (table === 'inventory_items') {
      return { select: itemsSelect, update: itemsUpdate, insert: itemsInsert };
    }
    if (table === 'inventory_movements') {
      return { select: movementsSelect, insert: movementsInsert, delete: movementsDelete };
    }
    throw new Error(`tabela inesperada: ${table}`);
  });

  return {
    itemsSelect, listOrder, stockEq, stockSingle, itemsUpdate, itemsUpdateIn,
    movementsSelect, movementsOrder, movementsEq, movementsInsert, insertSelect, insertSingle,
    movementsDelete, deleteEq, deleteSelect, deleteMaybeSingle, itemsInsert, itemInsertSelect,
    itemInsertMaybeSingle, itemsUpdateEq, itemUpdateSelect, itemUpdateMaybeSingle, rpc,
  };
}

function baseMovement(overrides: Partial<Omit<InventoryMovement, 'id' | 'created_at' | 'user_id'>> = {}) {
  return {
    item_id: 'item-1',
    type: 'IN' as const,
    quantity: 1,
    reason: null,
    from_location: null,
    to_location: null,
    job_id: null,
    ...overrides,
  };
}

describe('useInventoryMovements', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useAuth as unknown as Mock).mockReturnValue({ user: authedUser });
    (useRBAC as unknown as Mock).mockReturnValue({ isAdmin: false, isManager: true, isCoordinator: false });
  });

  it('não consulta quando não há usuário autenticado', async () => {
    (useAuth as unknown as Mock).mockReturnValue({ user: null });
    const { result } = renderHook(() => useInventoryMovements(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isPending).toBe(true));
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('busca todas as movimentações ordenadas por data quando nenhum item é informado', async () => {
    const mocks = mockSupabaseFrom({ movements: [{ id: 'm1' }] });

    const { result } = renderHook(() => useInventoryMovements(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(supabase.from).toHaveBeenCalledWith('inventory_movements');
    expect(mocks.movementsOrder).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(mocks.movementsEq).not.toHaveBeenCalled();
    expect(result.current.data).toEqual([{ id: 'm1' }]);
  });

  it('filtra movimentações por item_id quando um itemId é informado', async () => {
    const mocks = mockSupabaseFrom({ movements: [] });

    const { result } = renderHook(() => useInventoryMovements('item-9'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mocks.movementsEq).toHaveBeenCalledWith('item_id', 'item-9');
  });

  it('propaga o erro do Supabase', async () => {
    mockSupabaseFrom({ movementsError: new Error('falha de rede') });

    const { result } = renderHook(() => useInventoryMovements(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(Error);
  });
});

describe('useInventory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useAuth as unknown as Mock).mockReturnValue({ user: authedUser });
    (useRBAC as unknown as Mock).mockReturnValue({ isAdmin: false, isManager: true, isCoordinator: false });
  });

  it('calcula stats (valor do estoque e movimentações nas últimas 24h)', async () => {
    const now = new Date();
    const recent = new Date(now.getTime() - 60 * 60 * 1000).toISOString(); // 1h atrás
    const old = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString(); // 2 dias atrás

    mockSupabaseFrom({
      items: [
        { id: '1', current_stock: 10, price_per_unit: 5 },
        { id: '2', current_stock: 2, price_per_unit: 3 },
      ],
      movements: [
        { id: 'm1', created_at: recent },
        { id: 'm2', created_at: old },
      ],
    });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(result.current.stats.movementsCount24h).toBe(1));

    expect(result.current.stats.inventoryValue).toBe(10 * 5 + 2 * 3);
  });

  it('trata item sem price_per_unit (falsy) como zero no cálculo do valor total', async () => {
    mockSupabaseFrom({ items: [{ id: '1', current_stock: 10, price_per_unit: null }] });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.stats.inventoryValue).toBe(0);
  });

  it('rejeita uma saída (OUT) quando a quantidade excede o estoque atual (estoque não pode ficar negativo)', async () => {
    const mocks = mockSupabaseFrom({ stockCheck: { current_stock: 3, name: 'Tinta Azul' } });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const movement = baseMovement({ type: 'OUT', quantity: 5 });

    await expect(result.current.recordMovement(movement)).rejects.toThrow('Estoque insuficiente de Tinta Azul');
    expect(mocks.movementsInsert).not.toHaveBeenCalled();
  });

  it('permite uma saída (OUT) exatamente no limite do estoque', async () => {
    const mocks = mockSupabaseFrom({ stockCheck: { current_stock: 5, name: 'Solvente' } });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const movement = baseMovement({ type: 'OUT', quantity: 5, reason: 'consumo total' });

    await act(async () => {
      await result.current.recordMovement(movement);
    });

    expect(mocks.movementsInsert).toHaveBeenCalledWith([{ ...movement, user_id: authedUser.id }]);
  });

  it('rejeita quantidade zero ou negativa (o gatilho do banco inverteria o saldo)', async () => {
    const mocks = mockSupabaseFrom({});

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(
      result.current.recordMovement(baseMovement({ type: 'IN', quantity: 0 })),
    ).rejects.toThrow('Informe uma quantidade maior que zero');
    await expect(
      result.current.recordMovement(baseMovement({ type: 'IN', quantity: -5 })),
    ).rejects.toThrow('Informe uma quantidade maior que zero');

    // Nada chega ao banco: nem a checagem de saldo nem o insert.
    expect(mocks.stockEq).not.toHaveBeenCalled();
    expect(mocks.movementsInsert).not.toHaveBeenCalled();
  });

  it('rejeita registrar movimentação sem sessão de usuário ativa', async () => {
    (useAuth as unknown as Mock).mockReturnValue({ user: null });
    mockSupabaseFrom({});

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(result.current.recordMovement(baseMovement())).rejects.toThrow('Sessão expirada');
  });

  it('processa duas movimentações concorrentes no mesmo item de forma independente (sem deduplicar)', async () => {
    const mocks = mockSupabaseFrom({ stockCheck: { current_stock: 100, name: 'Cola' } });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const movementA = baseMovement({ type: 'OUT', quantity: 10, reason: 'a' });
    const movementB = baseMovement({ type: 'OUT', quantity: 20, reason: 'b' });

    await act(async () => {
      await Promise.all([
        result.current.recordMovement(movementA),
        result.current.recordMovement(movementB),
      ]);
    });

    // Cada chamada concorrente dispara sua própria checagem de estoque e seu próprio insert —
    // o hook não serializa nem deduplica movimentações do mesmo item.
    expect(mocks.stockEq).toHaveBeenCalledTimes(2);
    expect(mocks.movementsInsert).toHaveBeenCalledTimes(2);
  });

  it('desfaz (deleta) uma movimentação existente e confirma que a linha saiu', async () => {
    const mocks = mockSupabaseFrom({});

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.deleteMovement('mov-123');
    });

    expect(mocks.deleteEq).toHaveBeenCalledWith('id', 'mov-123');
    // O id de volta e o que prova que a policy deixou apagar.
    expect(mocks.deleteSelect).toHaveBeenCalledWith('id');
    expect(mocks.deleteMaybeSingle).toHaveBeenCalled();
  });

  it('rejeita quando o delete volta sem erro e sem linha (policy escondeu)', async () => {
    mockSupabaseFrom({ deleteResult: { data: null, error: null } });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(result.current.deleteMovement('mov-123')).rejects.toThrow(
      /Nenhuma movimentação foi desfeita/,
    );
  });

  it('propaga o erro ao tentar desfazer uma movimentação inexistente/duplicada', async () => {
    mockSupabaseFrom({ deleteError: new Error('movimentação não encontrada') });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(result.current.deleteMovement('mov-404')).rejects.toThrow('movimentação não encontrada');
  });

  it('transferItems retorna vazio e não chama o Supabase quando itemIds está vazio', async () => {
    const mocks = mockSupabaseFrom({});

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let value: { itemIds: string[]; transferidos: number } | undefined;
    await act(async () => {
      value = await result.current.transferItems({ fromLocation: 'A', toLocation: 'B', itemIds: [] });
    });

    expect(value).toEqual({ itemIds: [], transferidos: 0 });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.itemsUpdate).not.toHaveBeenCalled();
    expect(mocks.movementsInsert).not.toHaveBeenCalled();
  });

  it('transferItems faz a transferência inteira numa única RPC transacional', async () => {
    const mocks = mockSupabaseFrom({ rpcResult: { data: 2, error: null } });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let value: { itemIds: string[]; transferidos: number } | undefined;
    await act(async () => {
      value = await result.current.transferItems({ fromLocation: 'A', toLocation: 'B', itemIds: ['i1', 'i2'] });
    });

    expect(mocks.rpc).toHaveBeenCalledWith('transfer_inventory_items', {
      p_item_ids: ['i1', 'i2'],
      p_from_location: 'A',
      p_to_location: 'B',
    });
    // Nenhuma escrita solta do cliente: local e historico sao da mesma transacao.
    expect(mocks.itemsUpdate).not.toHaveBeenCalled();
    expect(mocks.movementsInsert).not.toHaveBeenCalled();
    expect(value).toEqual({ itemIds: ['i1', 'i2'], transferidos: 2 });
  });

  it('transferItems propaga a recusa da RPC (nada muda na tela)', async () => {
    mockSupabaseFrom({ rpcResult: { data: null, error: new Error('destino igual à origem') } });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(
      result.current.transferItems({ fromLocation: 'A', toLocation: 'A', itemIds: ['i1'] }),
    ).rejects.toThrow('destino igual à origem');
  });

  it('transferItems rejeita quando não há usuário autenticado', async () => {
    (useAuth as unknown as Mock).mockReturnValue({ user: null });
    mockSupabaseFrom({});

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(
      result.current.transferItems({ fromLocation: 'A', toLocation: 'B', itemIds: ['i1'] })
    ).rejects.toThrow('Sessão expirada');
  });


  describe('createItem (etapa 280)', () => {
    it('grava o item sem saldo e devolve o id', async () => {
      const mocks = mockSupabaseFrom();
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      let id: string | undefined;
      await act(async () => {
        id = await result.current.createItem({
          name: '  Tinta plastisol branca  ',
          category: 'ink',
          unit: ' kg ',
          min_stock_level: 5,
          price_per_unit: 32.5,
          location: '',
          specification: '  diluir 10%  ',
        });
      });

      expect(id).toBe('item-novo');
      expect(mocks.itemsInsert).toHaveBeenCalledTimes(1);
      const linha = mocks.itemsInsert.mock.calls[0][0][0];
      // Nome e unidade aparados, opcional vazio vira null, especificacao aparada.
      expect(linha.name).toBe('Tinta plastisol branca');
      expect(linha.unit).toBe('kg');
      expect(linha.location).toBeNull();
      expect(linha.specification).toBe('diluir 10%');
      // O saldo e mantido pelas movimentacoes: o formulario nao grava saldo.
      expect(linha).not.toHaveProperty('current_stock');
      // Exige o id de volta para nao confirmar cadastro que a policy recusou.
      expect(mocks.itemInsertSelect).toHaveBeenCalledWith('id');
    });

    it('falha quando o PostgREST volta sem erro e sem linha (policy escondeu)', async () => {
      mockSupabaseFrom({ itemInsertResult: { data: null, error: null } });
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(
        result.current.createItem({
          name: 'Tela 120',
          category: 'screen',
          unit: 'un',
          min_stock_level: 0,
          price_per_unit: 0,
          location: '',
          specification: '',
        }),
      ).rejects.toThrow(/Nenhum item foi criado/);
    });

    it('updateItem grava os campos de catalogo no item apontado', async () => {
      const mocks = mockSupabaseFrom();
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await act(async () => {
        await result.current.updateItem({
          id: 'item-1',
          form: {
            name: '  Tinta Azul  ',
            category: 'ink',
            unit: ' L ',
            min_stock_level: 8,
            price_per_unit: 50,
            location: 'A1',
            specification: '',
          },
        });
      });

      expect(mocks.itemsUpdate).toHaveBeenCalledTimes(1);
      const linha = mocks.itemsUpdate.mock.calls[0][0];
      expect(linha.name).toBe('Tinta Azul');
      expect(linha.unit).toBe('L');
      expect(linha.min_stock_level).toBe(8);
      expect(linha.specification).toBeNull();
      // O saldo nao e editavel: vem das movimentacoes.
      expect(linha).not.toHaveProperty('current_stock');
      expect(mocks.itemsUpdateEq).toHaveBeenCalledWith('id', 'item-1');
      expect(mocks.itemUpdateSelect).toHaveBeenCalledWith('id');
    });

    it('updateItem falha quando o PostgREST volta sem erro e sem linha (policy escondeu)', async () => {
      mockSupabaseFrom({ itemUpdateResult: { data: null, error: null } });
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(
        result.current.updateItem({
          id: 'item-1',
          form: {
            name: 'Tela 120',
            category: 'screen',
            unit: 'un',
            min_stock_level: 0,
            price_per_unit: 0,
            location: '',
            specification: '',
          },
        }),
      ).rejects.toThrow(/Nenhum item foi alterado/);
    });

    it('papel sem escrita no estoque marca canManageItems = false', async () => {
      (useRBAC as unknown as Mock).mockReturnValue({ isAdmin: false, isManager: false, isCoordinator: false });
      mockSupabaseFrom();
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      expect(result.current.canManageItems).toBe(false);
    });
  });
});
