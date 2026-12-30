import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useEnergy } from './useEnergy';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    auth: { getSession: vi.fn() },
  },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({ getConfig: (_k: string, d?: unknown) => d, updateConfig: vi.fn(), isUpdating: false }),
}));

/**
 * A.9.10 - um UPDATE/DELETE barrado pela policy volta do PostgREST com 0
 * linhas e sem erro. Sem `.select('id')` a tela anunciava "salvo" com o dado
 * intacto. Estes testes travam o comportamento nos dois sentidos.
 */
const capturado: {
  tabela: string | null;
  operacao: string | null;
  payload: Record<string, unknown> | null;
  resultado: { data: unknown; error: unknown };
  ultimaEscrita: { tabela: string | null; operacao: string | null } | null;
} = {
  tabela: null,
  operacao: null,
  payload: null,
  resultado: { data: [], error: null },
  ultimaEscrita: null,
};

function setup(resultado: { data: unknown; error: unknown }) {
  capturado.tabela = null;
  capturado.operacao = null;
  capturado.payload = null;
  capturado.ultimaEscrita = null;
  capturado.resultado = resultado;
  vi.mocked(supabase.from).mockImplementation((tbl: string) => {
    const b: Record<string, unknown> = {};
    Object.assign(b, {
      select() { return b; },
      gte() { return b; },
      lte() { return b; },
      eq() { return b; },
      order() { return b; },
      limit() { return b; },
      insert(payload: Record<string, unknown>) {
        capturado.tabela = tbl; capturado.operacao = 'insert'; capturado.payload = payload;
        return b;
      },
      update(payload: Record<string, unknown>) {
        capturado.tabela = tbl; capturado.operacao = 'update'; capturado.payload = payload;
        return b;
      },
      delete() {
        capturado.tabela = tbl; capturado.operacao = 'delete'; capturado.payload = null;
        return b;
      },
      maybeSingle: async () => ({ data: null, error: null }),
      single: async () => ({ data: null, error: null }),
      async then(resolve: (v: unknown) => void) {
        // Só a ESCRITA em teste devolve o resultado; as consultas de leitura do
        // hook (que também passam por `then`) continuam vazias - devolver ali
        // um objeto sem `recorded_at` fazia o cálculo de indicadores estourar.
        if (capturado.operacao) {
          const resposta = resultado;
          capturado.ultimaEscrita = { tabela: capturado.tabela, operacao: capturado.operacao };
          capturado.operacao = null;
          resolve(resposta);
        } else {
          resolve({ data: [], error: null });
        }
      },
    });
    return b;
  });
}

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

const dataRange = { start: new Date('2026-01-01'), end: new Date('2026-01-31') };

describe('useEnergy: escrita em energia confirma as linhas afetadas (A.9.10)', () => {
  beforeEach(() => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: { user: { id: 'user-42' } } },
      error: null,
    } as never);
  });

  it('corrigir leitura grava e aceita quando o PostgREST devolve a linha', async () => {
    setup({ data: [{ id: 'c1' }], error: null });
    const { result } = renderHook(() => useEnergy(dataRange), { wrapper: makeWrapper() });
    await result.current.updateConsumption.mutateAsync({ id: 'c1', consumption_kwh: 120 });
    expect(capturado.ultimaEscrita).toEqual({ tabela: 'energy_consumption', operacao: 'update' });
    await waitFor(() => expect(result.current.updateConsumption.isError).toBe(false));
  });

  it('corrigir leitura nao envia total_cost: quem calcula e o banco', async () => {
    setup({ data: [{ id: 'c1' }], error: null });
    const { result } = renderHook(() => useEnergy(dataRange), { wrapper: makeWrapper() });
    await result.current.updateConsumption.mutateAsync({ id: 'c1', consumption_kwh: 120 });
    expect(capturado.payload).toEqual({ consumption_kwh: 120 });
  });

  it('corrigir leitura falha quando nenhuma linha e alterada', async () => {
    setup({ data: [], error: null });
    const { result } = renderHook(() => useEnergy(dataRange), { wrapper: makeWrapper() });
    await expect(result.current.updateConsumption.mutateAsync({ id: 'c1', consumption_kwh: 120 }))
      .rejects.toThrow(/Nenhuma leitura foi corrigida/);
  });

  it('excluir leitura falha quando nenhuma linha e removida', async () => {
    setup({ data: [], error: null });
    const { result } = renderHook(() => useEnergy(dataRange), { wrapper: makeWrapper() });
    await expect(result.current.deleteConsumption.mutateAsync('c1'))
      .rejects.toThrow(/Nenhuma leitura foi excluida/);
  });

  it('cadastrar meta falha quando a policy barra o insert', async () => {
    setup({ data: [], error: null });
    const { result } = renderHook(() => useEnergy(dataRange), { wrapper: makeWrapper() });
    await expect(result.current.createTarget.mutateAsync({
      machine_id: null,
      technique_id: null,
      target_type: 'consumption',
      target_value: 9000,
      period_start: '2026-01-01',
      period_end: '2026-01-31',
      is_active: true,
    } as never)).rejects.toThrow(/Nenhuma meta foi cadastrada/);
  });

  it('alterar meta grava no energy_targets e aceita com linha devolvida', async () => {
    setup({ data: [{ id: 't1' }], error: null });
    const { result } = renderHook(() => useEnergy(dataRange), { wrapper: makeWrapper() });
    await result.current.updateTarget.mutateAsync({ id: 't1', target_value: 8500 });
    expect(capturado.ultimaEscrita).toEqual({ tabela: 'energy_targets', operacao: 'update' });
    expect(capturado.payload).toEqual({ target_value: 8500 });
  });

  it('alterar meta falha quando nenhuma linha e alterada', async () => {
    setup({ data: [], error: null });
    const { result } = renderHook(() => useEnergy(dataRange), { wrapper: makeWrapper() });
    await expect(result.current.updateTarget.mutateAsync({ id: 't1', target_value: 8500 }))
      .rejects.toThrow(/Nenhuma meta foi alterada/);
  });

  it('excluir meta falha quando nenhuma linha e removida', async () => {
    setup({ data: [], error: null });
    const { result } = renderHook(() => useEnergy(dataRange), { wrapper: makeWrapper() });
    await expect(result.current.deleteTarget.mutateAsync('t1'))
      .rejects.toThrow(/Nenhuma meta foi excluida/);
  });
});
