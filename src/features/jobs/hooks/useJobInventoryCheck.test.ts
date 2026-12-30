import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const { useInventoryMock, fromMock } = vi.hoisted(() => ({
  useInventoryMock: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('@/features/inventory', () => ({ useInventory: () => useInventoryMock() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: fromMock } }));

import { useJobInventoryCheck } from './useJobInventoryCheck';

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

/** Encadeamento real usado pelo hook: select().eq().eq().order().limit()` */
function fromComFicha(ficha: Array<{ id: string }>, materiais: unknown, erroMateriais: unknown = null) {
  return (tabela: string) => {
    if (tabela === 'technical_sheets') {
      const limit = vi.fn().mockResolvedValue({ data: ficha, error: null });
      const order = vi.fn(() => ({ limit }));
      const eq2 = vi.fn(() => ({ order }));
      const eq1 = vi.fn(() => ({ eq: eq2 }));
      return { select: vi.fn(() => ({ eq: eq1 })) };
    }
    const eq = vi.fn().mockResolvedValue({ data: materiais, error: erroMateriais });
    return { select: vi.fn(() => ({ eq })) };
  };
}

const item = (over: Record<string, unknown>) => ({
  id: 'i1', name: 'Papel couche', current_stock: 10, min_stock_level: 2, ...over,
});

beforeEach(() => { vi.clearAllMocks(); });

describe('useJobInventoryCheck (F-149)', () => {
  it('falha de leitura do estoque nao vira "tudo disponivel"', () => {
    useInventoryMock.mockReturnValue({ items: [], isLoading: false, error: new Error('RLS negou') });
    const { result } = renderHook(() => useJobInventoryCheck(undefined), { wrapper: wrapper() });
    expect(result.current.isCheckUnavailable).toBe(true);
    expect(result.current.checkError).toBeTruthy();
    expect(result.current.isAvailable).toBe(true);
  });

  it('item vinculado zerado vira falta; abaixo do minimo vira baixo', async () => {
    useInventoryMock.mockReturnValue({
      items: [item({ id: 'a', name: 'Caixa', current_stock: 0 }), item({ id: 'b', name: 'Fita', current_stock: 1, min_stock_level: 5 })],
      isLoading: false,
      error: null,
    });
    fromMock.mockImplementation(fromComFicha([{ id: 'ficha-1' }], [
      { name: 'Caixa', quantity: 1, inventory_item_id: 'a' },
      { name: 'Fita', quantity: 1, inventory_item_id: 'b' },
      { name: 'Papel couche', quantity: 1, inventory_item_id: 'i1' },
    ]));

    const { result } = renderHook(() => useJobInventoryCheck('tec-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.outOfStockItems).toEqual(['Caixa']);
    expect(result.current.lowStockItems).toEqual(['Fita']);
    expect(result.current.isAvailable).toBe(false);
    expect(result.current.isCheckUnavailable).toBe(false);
  });

  it('sem ficha publicada nao inventa falta de material', async () => {
    useInventoryMock.mockReturnValue({ items: [item({})], isLoading: false, error: null });
    fromMock.mockImplementation(fromComFicha([], []));

    const { result } = renderHook(() => useJobInventoryCheck('tec-2'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.outOfStockItems).toEqual([]);
    expect(result.current.isCheckUnavailable).toBe(false);
  });
});
