import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import {
  usePackagingChecklistItems,
  usePackagingChecklistItemMutations,
} from './usePackagingChecklistItems';

const mocks = vi.hoisted(() => ({
  store: {
    linhas: [] as Array<Record<string, unknown>>,
    inseridos: [] as Array<Record<string, unknown>>,
    atualizados: [] as Array<{ patch: Record<string, unknown>; id: string }>,
    tabelas: [] as string[],
    colunasSelecionadas: [] as string[],
    erroSelect: null as { message: string } | null,
    erroWrite: null as { message: string } | null,
    deleteChamado: 0,
  },
  loggerError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      mocks.store.tabelas.push(tabela);
      return {
        select: (colunas: string) => {
          mocks.store.colunasSelecionadas.push(colunas);
          return {
            order: () =>
              Promise.resolve({
                data: mocks.store.erroSelect ? null : mocks.store.linhas,
                error: mocks.store.erroSelect,
              }),
          };
        },
        insert: (linha: Record<string, unknown>) => {
          mocks.store.inseridos.push(linha);
          return Promise.resolve({ data: null, error: mocks.store.erroWrite });
        },
        update: (patch: Record<string, unknown>) => ({
          eq: (_coluna: string, valor: string) => {
            mocks.store.atualizados.push({ patch, id: valor });
            return Promise.resolve({ data: null, error: mocks.store.erroWrite });
          },
        }),
        delete: () => {
          mocks.store.deleteChamado += 1;
          return { eq: () => Promise.resolve({ data: null, error: null }) };
        },
      };
    },
  },
}));

vi.mock('@/lib/logger', () => ({
  logger: { error: (...args: unknown[]) => mocks.loggerError(...args) },
}));

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('usePackagingChecklistItems', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.store.linhas = [];
    mocks.store.inseridos = [];
    mocks.store.atualizados = [];
    mocks.store.tabelas = [];
    mocks.store.colunasSelecionadas = [];
    mocks.store.erroSelect = null;
    mocks.store.erroWrite = null;
    mocks.store.deleteChamado = 0;
  });

  it('lista o catálogo completo, inclusive itens inativos', async () => {
    mocks.store.linhas = [
      {
        id: 'item-1',
        label: 'Conferir quantidade',
        description: null,
        is_required: true,
        item_order: 1,
        is_active: true,
      },
      {
        id: 'item-2',
        label: 'Item antigo',
        description: 'desativado',
        is_required: false,
        item_order: 2,
        is_active: false,
      },
    ];

    const { result } = renderHook(() => usePackagingChecklistItems(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(2);
    expect(result.current.data?.map((i) => i.is_active)).toEqual([true, false]);
    expect(mocks.store.tabelas).toContain('packaging_checklist_items');
  });

  it('propaga erro de leitura e registra no logger', async () => {
    mocks.store.erroSelect = { message: 'rls denied' };

    const { result } = renderHook(() => usePackagingChecklistItems(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mocks.loggerError).toHaveBeenCalled();
  });

  it('insere item novo com label normalizado e ativo por padrão', async () => {
    const { result } = renderHook(() => usePackagingChecklistItemMutations(), {
      wrapper: wrapper(),
    });

    await result.current.save.mutateAsync({
      label: '  Conferir etiqueta  ',
      description: '  usar leitor  ',
      is_required: true,
      item_order: 3,
    });

    expect(mocks.store.inseridos).toEqual([
      {
        label: 'Conferir etiqueta',
        description: 'usar leitor',
        is_required: true,
        item_order: 3,
        is_active: true,
      },
    ]);
    expect(mocks.store.atualizados).toHaveLength(0);
  });

  it('atualiza em vez de inserir quando recebe id', async () => {
    const { result } = renderHook(() => usePackagingChecklistItemMutations(), {
      wrapper: wrapper(),
    });

    await result.current.save.mutateAsync({
      id: 'item-1',
      label: 'Conferir quantidade',
      description: '',
      is_required: false,
      item_order: 5,
      is_active: false,
    });

    expect(mocks.store.inseridos).toHaveLength(0);
    expect(mocks.store.atualizados).toEqual([
      {
        id: 'item-1',
        patch: {
          label: 'Conferir quantidade',
          description: null,
          is_required: false,
          item_order: 5,
          is_active: false,
        },
      },
    ]);
  });

  it('desativa por baixa lógica (is_active=false), sem apagar a linha', async () => {
    const { result } = renderHook(() => usePackagingChecklistItemMutations(), {
      wrapper: wrapper(),
    });

    await result.current.deactivate.mutateAsync('item-9');

    expect(mocks.store.atualizados).toEqual([{ id: 'item-9', patch: { is_active: false } }]);
    expect(mocks.store.deleteChamado).toBe(0);
  });

  it('propaga erro de escrita para a UI tratar', async () => {
    mocks.store.erroWrite = { message: 'new row violates row-level security policy' };

    const { result } = renderHook(() => usePackagingChecklistItemMutations(), {
      wrapper: wrapper(),
    });

    await expect(
      result.current.save.mutateAsync({ label: 'X', is_required: true, item_order: 1 }),
    ).rejects.toMatchObject({ message: 'new row violates row-level security policy' });
  });
});
