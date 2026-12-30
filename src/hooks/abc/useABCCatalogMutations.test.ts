import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { AuthContext } from '@/features/auth';
import type { AuthContextType } from '@/features/auth';
import { useABCCatalogMutations } from './useABCCatalogMutations';

const mocks = vi.hoisted(() => ({
  store: {
    inseridos: [] as Array<{ tabela: string; linha: Record<string, unknown> }>,
    atualizados: [] as Array<{ tabela: string; patch: Record<string, unknown>; id: string }>,
    // undefined = devolve a linha gravada; null = policy escondeu a linha.
    linhaDevolvida: undefined as Record<string, unknown> | null | undefined,
  },
  toastSuccess: vi.fn(),
  showErrorToast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      insert: (linha: Record<string, unknown>) => {
        mocks.store.inseridos.push({ tabela, linha });
        return {
          select: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: mocks.store.linhaDevolvida === undefined ? { id: 'novo' } : mocks.store.linhaDevolvida,
                error: null,
              }),
          }),
        };
      },
      update: (patch: Record<string, unknown>) => ({
        eq: (_coluna: string, valor: string) => {
          mocks.store.atualizados.push({ tabela, patch, id: valor });
          return {
            select: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: mocks.store.linhaDevolvida === undefined ? { id: valor } : mocks.store.linhaDevolvida,
                  error: null,
                }),
            }),
          };
        },
      }),
    }),
  },
}));

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess, error: vi.fn() } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: mocks.showErrorToast }));
// Barrel de auth reduzido ao contexto: o resto (MFA, sessao, servicos) nao
// participa do catalogo.
vi.mock('@/features/auth', async () => {
  const react = await vi.importActual<typeof import('react')>('react');
  return { AuthContext: react.createContext<AuthContextType | undefined>(undefined) };
});

function wrapper(isCoordinator = true) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(
        AuthContext.Provider,
        { value: { isCoordinator } as unknown as AuthContextType },
        children,
      ),
    );
}

const renderCatalogo = (isCoordinator = true) =>
  renderHook(() => useABCCatalogMutations(), { wrapper: wrapper(isCoordinator) });

describe('useABCCatalogMutations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.store.inseridos = [];
    mocks.store.atualizados = [];
    mocks.store.linhaDevolvida = undefined;
  });

  it('cria atividade ativa com o direcionador escolhido', async () => {
    const { result } = renderCatalogo();

    await result.current.createActivity.mutateAsync({
      name: 'Gravação a laser',
      description: 'Corte e marcação',
      cost_driver: 'machine_hours',
      technique_id: 'laser',
    });

    expect(mocks.store.inseridos).toEqual([
      {
        tabela: 'abc_activities',
        linha: {
          name: 'Gravação a laser',
          description: 'Corte e marcação',
          cost_driver: 'machine_hours',
          technique_id: 'laser',
          is_active: true,
        },
      },
    ]);
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Atividade criada');
  });

  it('renomeia e troca o direcionador da atividade escolhida', async () => {
    const { result } = renderCatalogo();

    await result.current.updateActivity.mutateAsync({
      id: 'atv-1',
      name: 'Gravação UV',
      description: null,
      cost_driver: 'quantity',
      technique_id: null,
    });

    expect(mocks.store.atualizados).toHaveLength(1);
    const atualizado = mocks.store.atualizados[0];
    expect(atualizado.tabela).toBe('abc_activities');
    expect(atualizado.id).toBe('atv-1');
    expect(atualizado.patch.name).toBe('Gravação UV');
    expect(atualizado.patch.cost_driver).toBe('quantity');
    expect(atualizado.patch.technique_id).toBeNull();
    expect(atualizado.patch.updated_at).toEqual(expect.any(String));
  });

  it('desativa atividade por is_active em vez de apagar o histórico de custo', async () => {
    const { result } = renderCatalogo();

    await result.current.deactivateActivity.mutateAsync('atv-2');

    expect(mocks.store.atualizados[0].tabela).toBe('abc_activities');
    expect(mocks.store.atualizados[0].id).toBe('atv-2');
    expect(mocks.store.atualizados[0].patch.is_active).toBe(false);
  });

  it('cria pool de custo ativo com tipo e orçamento', async () => {
    const { result } = renderCatalogo();

    await result.current.createCostPool.mutateAsync({
      name: 'Mão de obra direta',
      description: null,
      pool_type: 'direct_labor',
      monthly_budget: 12500.5,
    });

    expect(mocks.store.inseridos).toEqual([
      {
        tabela: 'abc_cost_pools',
        linha: {
          name: 'Mão de obra direta',
          description: null,
          pool_type: 'direct_labor',
          monthly_budget: 12500.5,
          is_active: true,
        },
      },
    ]);
  });

  it('atualiza e desativa pool de custo na tabela abc_cost_pools', async () => {
    const { result } = renderCatalogo();

    await result.current.updateCostPool.mutateAsync({
      id: 'pool-1',
      name: 'Overhead fábrica',
      description: null,
      pool_type: 'overhead',
      monthly_budget: 800,
    });
    await result.current.deactivateCostPool.mutateAsync('pool-9');

    expect(mocks.store.atualizados.map((a) => a.tabela)).toEqual(['abc_cost_pools', 'abc_cost_pools']);
    expect(mocks.store.atualizados[0].patch.name).toBe('Overhead fábrica');
    expect(mocks.store.atualizados[1].id).toBe('pool-9');
    expect(mocks.store.atualizados[1].patch.is_active).toBe(false);
  });

  it('não confirma gravação quando a policy esconde a linha (sem erro e sem linha)', async () => {
    mocks.store.linhaDevolvida = null;
    const { result } = renderCatalogo();

    await expect(
      result.current.createActivity.mutateAsync({
        name: 'Montagem',
        description: null,
        cost_driver: 'setup_count',
        technique_id: null,
      }),
    ).rejects.toThrow(/permissão/);
    await expect(result.current.deactivateCostPool.mutateAsync('pool-1')).rejects.toThrow(/permissão/);

    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.showErrorToast).toHaveBeenCalledTimes(2);
  });

  it('só libera o catálogo para quem a policy deixa escrever', () => {
    expect(renderCatalogo(false).result.current.podeGerenciarCatalogo).toBe(false);
    expect(renderCatalogo(true).result.current.podeGerenciarCatalogo).toBe(true);
    // Sem AuthProvider (arvore de leitura, como useKPIs) nao oferece escrita.
    const semProvider = renderHook(() => useABCCatalogMutations(), {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(
          QueryClientProvider,
          { client: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) },
          children,
        ),
    });
    expect(semProvider.result.current.podeGerenciarCatalogo).toBe(false);
  });
});
