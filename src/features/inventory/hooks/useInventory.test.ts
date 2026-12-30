import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: vi.fn(),
  usePresenceChannel: vi.fn(() => null),
  __resetRealtimeRegistryForTests: vi.fn(),
}));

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
    functions: { invoke: vi.fn() },
  },
}));

import { useInventory, useInventoryMovements, InventoryMovement } from './useInventory';
import { toast } from 'sonner';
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
  // N31: o historico pagina com fetchAllRows, entao a cadeia real e
  // select -> order -> order(desempate) -> [eq(item_id)] -> range -> thenavel.
  // O objeto e auto-referente para aceitar N orders e continuar encadeando
  // depois do .eq().
  const movementsPage = vi.fn().mockResolvedValue({ data: opts.movements ?? [], error: opts.movementsError ?? null });
  const movementsChain: Record<string, unknown> = {
    data: opts.movements ?? [],
    error: opts.movementsError ?? null,
    range: movementsPage,
  };
  movementsChain.order = vi.fn(() => movementsChain);
  const movementsEq = vi.fn(() => movementsChain);
  movementsChain.eq = movementsEq;
  const movementsOrder = movementsChain.order as Mock;
  const movementsSelect = vi.fn(() => ({ order: movementsOrder }));

  const insertSingle = vi.fn().mockResolvedValue(opts.insertResult ?? { data: { id: 'mv-x' }, error: null });
  const insertSelect = vi.fn(() => ({ single: insertSingle }));
  const movementsInsert = vi.fn(() => ({
    select: insertSelect,
    error: opts.insertBulkError ?? null,
    data: null,
  }));

  // O Supabase real devolve a cadeia .delete().eq().select(); o hook usa
  // select('id') para saber se alguma linha foi de fato apagada.
  const deleteSelect = vi.fn().mockResolvedValue({
    data: opts.deleteError ? null : [{ id: 'mov-123' }],
    error: opts.deleteError ?? null,
  });
  const deleteEq = vi.fn(() => ({ select: deleteSelect }));
  const movementsDelete = vi.fn(() => ({ eq: deleteEq }));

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
    movementsDelete, deleteEq, deleteSelect, itemsInsert, itemInsertSelect, itemInsertMaybeSingle,
    itemsUpdateEq, itemUpdateSelect, itemUpdateMaybeSingle,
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
    (useRBAC as unknown as Mock).mockReturnValue({ isAdmin: false, isManager: true, isCoordinator: false, hasPermission: () => true });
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
    // N31: sem desempate por id a paginacao por offset pode duplicar/omitir
    // linhas quando duas movements tem o mesmo created_at.
    expect(mocks.movementsOrder).toHaveBeenCalledWith('id', { ascending: false });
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
    (useRBAC as unknown as Mock).mockReturnValue({ isAdmin: false, isManager: true, isCoordinator: false, hasPermission: () => true });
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

  it('F-163: estorno de saida devolve o saldo pela quantidade original, nao pelo sinal', async () => {
    // O trigger rollback_inventory_stock soma OLD.quantity justamente porque a
    // quantidade gravada e sempre positiva. Um teste de regressao que invertesse
    // o sinal da saida (ex.: -5) faria o estorno SUBTRAIR estoque.
    const mocks = mockSupabaseFrom({ stockCheck: { current_stock: 10, name: 'Verniz' }, movements: [] });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const movement = baseMovement({ type: 'OUT', quantity: 4, reason: 'separacao da OS' });
    await act(async () => { await result.current.recordMovement(movement); });

    const gravado = (mocks.movementsInsert.mock.calls[0] as unknown[])[0] as Array<{ quantity: number; type: string; reason?: string }>;
    expect(gravado[0].quantity).toBe(4);
    expect(gravado[0].quantity).toBeGreaterThan(0);
    expect(gravado[0].type).toBe('OUT');
    // O motivo e a rastreabilidade da baixa: sem ele o historico nao explica a saida.
    expect(gravado[0].reason).toBe('separacao da OS');
  });

  it('rejeita entrada com quantidade zero sem gravar nada', async () => {
    // R5: zero nao movimenta estoque e so polui o historico.
    const mocks = mockSupabaseFrom({});

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const movement = baseMovement({ type: 'IN', quantity: 0, reason: 'ajuste de inventario' });

    await expect(result.current.recordMovement(movement)).rejects.toThrow(
      'A quantidade do movimento precisa ser maior que zero',
    );
    expect(mocks.stockEq).not.toHaveBeenCalled();
    expect(mocks.movementsInsert).not.toHaveBeenCalled();
  });

  it('rejeita saida com quantidade negativa sem somar ao estoque', async () => {
    // R5: -10 numa saida invertia o sinal e aumentava o saldo.
    const mocks = mockSupabaseFrom({ stockCheck: { current_stock: 5, name: 'Solvente' } });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const movement = baseMovement({ type: 'OUT', quantity: -10, reason: 'erro de digitacao' });

    await expect(result.current.recordMovement(movement)).rejects.toThrow(
      'A quantidade do movimento precisa ser maior que zero',
    );
    expect(mocks.movementsInsert).not.toHaveBeenCalled();
  });

  it('rejeita registrar movimentação sem sessão de usuário ativa', async () => {
    (useAuth as unknown as Mock).mockReturnValue({ user: null });
    mockSupabaseFrom({});
    (supabase as unknown as { rpc: Mock }).rpc = vi.fn();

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

  it('desfaz (deleta) uma movimentação existente', async () => {
    const mocks = mockSupabaseFrom({});

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.deleteMovement('mov-123');
    });

    expect(mocks.deleteEq).toHaveBeenCalledWith('id', 'mov-123');
  });

  it('propaga o erro ao tentar desfazer uma movimentação inexistente/duplicada', async () => {
    mockSupabaseFrom({ deleteError: new Error('movimentação não encontrada') });

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(result.current.deleteMovement('mov-404')).rejects.toThrow('movimentação não encontrada');
  });

  it('avisa quando o DELETE não apagou nada (RLS ou id de outro usuário)', async () => {
    mockSupabaseFrom({});
    // DELETE barrado por RLS responde sem erro e sem linhas; antes o hook
    // devolvia sucesso e o saldo continuava com o movimento aplicado.
    const deleteSelect = vi.fn().mockResolvedValue({ data: [], error: null });
    const deleteEq = vi.fn(() => ({ select: deleteSelect }));
    (supabase as unknown as { from: Mock }).from = vi.fn((table: string) =>
      table === 'inventory_items'
        ? { select: vi.fn(() => ({ order: vi.fn(() => ({ order: vi.fn().mockResolvedValue({ data: [], error: null }) })) })) }
        : { select: vi.fn(() => ({ limit: vi.fn().mockResolvedValue({ data: [], error: null }) })), delete: vi.fn(() => ({ eq: deleteEq })) }
    );

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(result.current.deleteMovement('mov-alheio')).rejects.toThrow('Nenhuma movimentação foi desfeita');
  });

  it('transferItems retorna lista vazia e não chama o Supabase quando itemIds está vazio', async () => {
    mockSupabaseFrom({});
    const rpc = vi.fn();
    (supabase as unknown as { rpc: Mock }).rpc = rpc;

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let value: string[] | number | undefined;
    await act(async () => {
      value = await result.current.transferItems({ fromLocation: 'A', toLocation: 'B', itemIds: [] });
    });

    expect(value).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('transferItems chama a RPC atomica com os itens e os locais (F-150)', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 2, error: null });
    (supabase as unknown as { rpc: Mock }).rpc = rpc;

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let value: string[] | number | undefined;
    await act(async () => {
      value = await result.current.transferItems({ fromLocation: 'A', toLocation: 'B', itemIds: ['i1', 'i2'] });
    });

    expect(rpc).toHaveBeenCalledWith('transfer_inventory_items', {
      p_item_ids: ['i1', 'i2'],
      p_from_location: 'A',
      p_to_location: 'B',
    });
    expect(value).toBe(2);
  });

  it('transferItems propaga o erro da RPC e nao afirma transferencia concluida', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: new Error('sem permissao') });
    (supabase as unknown as { rpc: Mock }).rpc = rpc;

    const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(
      result.current.transferItems({ fromLocation: 'A', toLocation: 'B', itemIds: ['i1'] })
    ).rejects.toThrow('sem permissao');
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
      (useRBAC as unknown as Mock).mockReturnValue({ isAdmin: false, isManager: false, isCoordinator: false, hasPermission: () => false });
      mockSupabaseFrom();
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      expect(result.current.canManageItems).toBe(false);
    });
  });

  // Etapa 281: a trilha de auditoria (quem desativou e quando) fica na linha.
  describe('trilha de auditoria ao desativar/reativar item', () => {
    it('desativar grava quem e quando na própria linha', async () => {
      const mocks = mockSupabaseFrom();
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await act(async () => { await result.current.setItemActive({ id: 'item-1', active: false }); });

      expect(mocks.itemsUpdate).toHaveBeenCalledWith({
        is_active: false,
        deactivated_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        deactivated_by: authedUser.id,
      });
      expect(mocks.itemsUpdateEq).toHaveBeenCalledWith('id', 'item-1');
    });

    it('reativar limpa a trilha', async () => {
      const mocks = mockSupabaseFrom();
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await act(async () => { await result.current.setItemActive({ id: 'item-1', active: true }); });

      expect(mocks.itemsUpdate).toHaveBeenCalledWith({
        is_active: true,
        deactivated_at: null,
        deactivated_by: null,
      });
    });

    it('não afirma sucesso quando a policy esconde a linha', async () => {
      mockSupabaseFrom({ itemUpdateResult: { data: null, error: null } });
      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(result.current.setItemActive({ id: 'item-1', active: false })).rejects.toThrow(
        /Nenhum item foi alterado/,
      );
      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  // Os gatilhos de `inventory_movements` recusam a operação com mensagem pronta
  // em PT-BR (item, quantidade pedida, saldo disponível). O rótulo genérico
  // passado a `showErrorToast` vencia a mensagem do banco e o operador nunca
  // via o motivo.
  describe('motivo da recusa do banco', () => {
    it('mostra ao operador a mensagem exata do gatilho de estoque insuficiente', async () => {
      // Saldo suficiente na checagem do cliente e insuficiente no insert:
      // alguem consumiu o item entre as duas chamadas e o gatilho barrou.
      mockSupabaseFrom({
        stockCheck: { current_stock: 10, name: 'Tinta Azul' },
        insertResult: {
          data: null,
          error: {
            message: 'Estoque insuficiente para o item Tinta Azul: solicitado 5, disponível 2',
            code: 'P0001',
            details: null,
            hint: null,
          },
        },
      });

      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(
        result.current.recordMovement(baseMovement({ type: 'OUT', quantity: 5 })),
      ).rejects.toBeTruthy();

      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      expect(toast.error).toHaveBeenCalledWith(
        'Estoque insuficiente para o item Tinta Azul: solicitado 5, disponível 2',
        expect.anything(),
      );
    });

    it('ao desfazer, mostra o motivo do gatilho no lugar de "[object Object]"', async () => {
      mockSupabaseFrom({
        deleteError: {
          message:
            'Ajuste não pode ser desfeito: o saldo anterior não foi registrado. Faça um novo ajuste com a quantidade correta.',
          code: '22023',
          details: null,
          hint: null,
        },
      });

      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(result.current.deleteMovement('mov-123')).rejects.toBeTruthy();

      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      expect(toast.error).toHaveBeenCalledWith(
        'Ajuste não pode ser desfeito: o saldo anterior não foi registrado. Faça um novo ajuste com a quantidade correta.',
        expect.anything(),
      );
      const textos = (toast.error as unknown as Mock).mock.calls.map(call => String(call[0]));
      expect(textos.some(texto => texto.includes('[object Object]'))).toBe(false);
    });

    // Safari/iOS lança `TypeError: Load failed` quando o fetch falha, e nenhuma
    // palavra-chave de `categorizeError` casa com esse texto: sem o corte por
    // código do Postgres a mensagem em inglês ia direto para o toast.
    it('não vaza mensagem técnica em inglês quando o erro não tem código do banco', async () => {
      mockSupabaseFrom({
        stockCheck: { current_stock: 10, name: 'Tinta Azul' },
        insertResult: { data: null, error: new TypeError('Load failed') },
      });

      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(
        result.current.recordMovement(baseMovement({ type: 'OUT', quantity: 1 })),
      ).rejects.toBeTruthy();

      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      expect(toast.error).toHaveBeenCalledWith('Erro ao registrar movimentação', expect.anything());
      const textos = (toast.error as unknown as Mock).mock.calls.map(call => String(call[0]));
      expect(textos.some(texto => texto.includes('Load failed'))).toBe(false);
    });

    it('erro tecnico sem motivo de negocio continua com o rotulo da tela', async () => {
      mockSupabaseFrom({
        stockCheck: { current_stock: 10, name: 'Tinta Azul' },
        insertResult: { data: null, error: { message: 'Failed to fetch', code: null } },
      });

      const { result } = renderHook(() => useInventory(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(
        result.current.recordMovement(baseMovement({ type: 'OUT', quantity: 1 })),
      ).rejects.toBeTruthy();

      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      expect(toast.error).toHaveBeenCalledWith('Erro ao registrar movimentação', expect.anything());
    });
  });
});
