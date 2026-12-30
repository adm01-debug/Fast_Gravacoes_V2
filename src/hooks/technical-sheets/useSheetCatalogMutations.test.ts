import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import type { RealtimeMock } from '@/test/realtimeMock';
import { assertNonNull } from '@/test/assertNonNull';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const holder = vi.hoisted(() => ({ realtime: null as RealtimeMock | null }));

vi.mock('@/integrations/supabase/client', async () => {
  const { createRealtimeMock } = await import('@/test/realtimeMock');
  holder.realtime = createRealtimeMock();
  return { supabase: { from: vi.fn(), ...holder.realtime.supabase } };
});

import { useSheetCatalog, useSheetCatalogMutations } from './useSheetCatalogMutations';
import { supabase } from '@/integrations/supabase/client';

const from = supabase.from as unknown as ReturnType<typeof vi.fn>;

interface Resposta {
  data?: { id: string } | null;
  error?: { code?: string; message: string } | null;
}

/**
 * `maybeSingle()` apos `.select('id')`: e assim que o hook descobre se a linha
 * foi mesmo gravada — RLS barrando UPDATE/DELETE volta 204 sem erro e sem linha.
 */
function mockTabela(opts: {
  lista?: Array<{ id: string; name: string; description: string | null }>;
  insert?: Resposta;
  update?: Resposta;
  remove?: Resposta;
}) {
  const insertFn = vi.fn(() => ({
    select: vi.fn(() => ({
      maybeSingle: vi.fn().mockResolvedValue({
        data: opts.insert?.data ?? null,
        error: opts.insert?.error ?? null,
      }),
    })),
  }));
  const updateFn = vi.fn(() => ({
    eq: vi.fn(() => ({
      select: vi.fn(() => ({
        maybeSingle: vi.fn().mockResolvedValue({
          data: opts.update?.data ?? null,
          error: opts.update?.error ?? null,
        }),
      })),
    })),
  }));
  const deleteFn = vi.fn(() => ({
    eq: vi.fn(() => ({
      select: vi.fn(() => ({
        maybeSingle: vi.fn().mockResolvedValue({
          data: opts.remove?.data ?? null,
          error: opts.remove?.error ?? null,
        }),
      })),
    })),
  }));
  const selectFn = vi.fn(() => ({
    order: vi.fn().mockResolvedValue({ data: opts.lista ?? [], error: null }),
  }));
  from.mockReturnValue({
    insert: insertFn,
    update: updateFn,
    delete: deleteFn,
    select: selectFn,
  });
  return { insertFn, updateFn, deleteFn, selectFn };
}

function criarCliente() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  vi.clearAllMocks();
  // O registro de canais de `useRealtimeChannel` é singleton de módulo: sem zerar,
  // o handler de um caso anterior continuaria pendurado no mesmo nome de canal.
  holder.realtime?.reset();
});

describe('catálogo da ficha técnica: material e categoria de produto', () => {
  it('cadastra material novo e invalida a lista ["materials"] para o select aparecer', async () => {
    const mocks = mockTabela({ insert: { data: { id: 'mat-1' } } });
    const client = criarCliente();
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useSheetCatalogMutations('materials'), {
      wrapper: wrapper(client),
    });

    await result.current.createEntry.mutateAsync({ name: '  Lona 440g  ', description: '  PVC  ' });

    expect(from).toHaveBeenCalledWith('materials');
    expect(mocks.insertFn).toHaveBeenCalledWith({ name: 'Lona 440g', description: 'PVC' });
    await waitFor(() => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['materials'] });
    });
  });

  it('cadastra categoria de produto nova e invalida ["product-categories"]', async () => {
    const mocks = mockTabela({ insert: { data: { id: 'cat-1' } } });
    const client = criarCliente();
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useSheetCatalogMutations('product-categories'), {
      wrapper: wrapper(client),
    });

    await result.current.createEntry.mutateAsync({ name: 'Camiseta' });

    expect(from).toHaveBeenCalledWith('product_categories');
    expect(mocks.insertFn).toHaveBeenCalledWith({ name: 'Camiseta', description: null });
    await waitFor(() => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['product-categories'] });
    });
  });

  it('renomeia e não confirma gravação quando a RLS devolve 0 linhas sem erro', async () => {
    mockTabela({ update: { data: null, error: null } });
    const client = criarCliente();

    const { result } = renderHook(() => useSheetCatalogMutations('materials'), {
      wrapper: wrapper(client),
    });

    await expect(
      result.current.renameEntry.mutateAsync({ id: 'mat-1', name: 'Lona 500g' }),
    ).rejects.toThrow(/coordenador/i);
  });

  it('renomeia de verdade quando a linha volta', async () => {
    const mocks = mockTabela({ update: { data: { id: 'mat-1' } } });
    const client = criarCliente();

    const { result } = renderHook(() => useSheetCatalogMutations('materials'), {
      wrapper: wrapper(client),
    });

    await expect(
      result.current.renameEntry.mutateAsync({ id: 'mat-1', name: 'Lona 500g' }),
    ).resolves.toBe('mat-1');
    expect(mocks.updateFn).toHaveBeenCalledWith({ name: 'Lona 500g', description: null });
  });

  it('exclui e mostra a causa real quando a FK da ficha técnica barra o DELETE', async () => {
    mockTabela({
      remove: { error: { code: '23503', message: 'violates foreign key constraint' } },
    });
    const client = criarCliente();

    const { result } = renderHook(() => useSheetCatalogMutations('materials'), {
      wrapper: wrapper(client),
    });

    await expect(
      result.current.deleteEntry.mutateAsync({ id: 'mat-1', name: 'Lona 440g' }),
    ).rejects.toThrow(/fichas técnicas usando este material/i);
  });

  it('exclui de verdade e invalida a lista', async () => {
    const mocks = mockTabela({ remove: { data: { id: 'mat-1' } } });
    const client = criarCliente();
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useSheetCatalogMutations('materials'), {
      wrapper: wrapper(client),
    });

    await result.current.deleteEntry.mutateAsync({ id: 'mat-1', name: 'Lona 440g' });

    expect(mocks.deleteFn).toHaveBeenCalled();
    await waitFor(() => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['materials'] });
    });
  });

  it('lê o catálogo sob a mesma queryKey usada pelos selects do editor', async () => {
    mockTabela({ lista: [{ id: 'cat-1', name: 'Camiseta', description: null }] });
    const client = criarCliente();

    const { result } = renderHook(() => useSheetCatalog('product-categories'), {
      wrapper: wrapper(client),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toEqual([{ id: 'cat-1', name: 'Camiseta', description: null }]);
    expect(client.getQueryData(['product-categories'])).toBeDefined();
  });

  it('assina materials no Realtime e recarrega a lista quando outra aba cadastra', async () => {
    mockTabela({ lista: [{ id: 'mat-1', name: 'Lona 440g', description: null }] });
    const client = criarCliente();

    const { result } = renderHook(() => useSheetCatalog('materials'), {
      wrapper: wrapper(client),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(assertNonNull(holder.realtime, 'realtime').hasHandler).toBe(true);

    const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => assertNonNull(holder.realtime, 'realtime').emitFor('materials'));

    await waitFor(() => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['materials'] });
    });
  });

  it('assina product_categories no Realtime e recarrega as fichas técnicas', async () => {
    mockTabela({ lista: [{ id: 'cat-1', name: 'Camiseta', description: null }] });
    const client = criarCliente();

    const { result } = renderHook(() => useSheetCatalog('product-categories'), {
      wrapper: wrapper(client),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => assertNonNull(holder.realtime, 'realtime').emitFor('product_categories'));

    await waitFor(() => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['technical-sheets'] });
    });
  });
});
