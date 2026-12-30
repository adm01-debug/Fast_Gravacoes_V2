import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useEnergy } from './useEnergy';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({ getConfig: (_k: string, d?: unknown) => d, updateConfig: vi.fn(), isUpdating: false }),
}));

type Escrita = { tabela: string; operacao: 'update' | 'delete' | 'insert'; dados?: Record<string, unknown>; id?: string };

/**
 * A.9.10: alterar/excluir meta de energia. A policy de UPDATE/DELETE exige
 * papel; quando o PostgREST barra, ele volta sem erro e sem linha - o hook tem
 * que transformar isso em falha, senao a tela confirma uma alteracao que nao
 * aconteceu.
 */
function montar(escritas: Escrita[], resultado: { linhas: unknown[] | null }) {
  vi.mocked(supabase.from).mockImplementation((tbl: string) => {
    const registro: Partial<Escrita> = { tabela: tbl };
    const leitura: Record<string, any> = {
      select: () => leitura,
      gte: () => leitura,
      lte: () => leitura,
      eq: () => leitura,
      order: () => leitura,
      limit: () => leitura,
      maybeSingle: async () => ({ data: (resultado.linhas ?? [])[0] ?? null, error: null }),
      single: async () => ({ data: (resultado.linhas ?? [])[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
    };
    const escrita: Record<string, any> = {
      update: (dados: Record<string, unknown>) => { escritas.push({ tabela: tbl, operacao: 'update', dados }); return escrita; },
      delete: () => { escritas.push({ tabela: tbl, operacao: 'delete' }); return escrita; },
      insert: (dados: Record<string, unknown>) => { escritas.push({ tabela: tbl, operacao: 'insert', dados }); return escrita; },
      eq: (coluna: string, valor: string) => { if (coluna === 'id') escritas[escritas.length - 1].id = valor; return escrita; },
      select: () => escrita,
      maybeSingle: async () => ({ data: (resultado.linhas ?? [])[0] ?? null, error: null }),
      // A branch original resolvia com data null; o hook da main le `data` de
      // .select('id') e so aceita a escrita quando vem linha - mesmo contrato
      // do PostgREST real, que devolve as linhas afetadas.
      then: (resolve: (v: unknown) => void) => resolve({ data: resultado.linhas, error: null }),
    };
    const alvo = tbl === 'energy_targets' ? escrita : leitura;
    void registro;
    return alvo;
  });
}

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

describe('useEnergy: metas editaveis (A.9.10)', () => {
  it('altera a meta e envia so os campos informados', async () => {
    const escritas: Escrita[] = [];
    montar(escritas, { linhas: [{ id: 'meta-1' }] });
    const { result } = renderHook(() => useEnergy(), { wrapper: wrapper() });

    await act(async () => {
      await result.current.updateTarget.mutateAsync({ id: 'meta-1', target_value: 9000 });
    });

    await waitFor(() => expect(result.current.updateTarget.isSuccess).toBe(true));
    expect(escritas).toEqual([
      { tabela: 'energy_targets', operacao: 'update', dados: { target_value: 9000 }, id: 'meta-1' },
    ]);
  });

  it('falha quando a policy barra a alteracao (volta sem linha)', async () => {
    const escritas: Escrita[] = [];
    montar(escritas, { linhas: [] });
    const { result } = renderHook(() => useEnergy(), { wrapper: wrapper() });

    await act(async () => {
      await expect(result.current.updateTarget.mutateAsync({ id: 'meta-1', target_value: 9000 })).rejects.toThrow(/permiss/i);
    });
  });

  it('exclui a meta e falha quando nada e removido', async () => {
    const escritas: Escrita[] = [];
    montar(escritas, { linhas: [{ id: 'meta-1' }] });
    const primeira = renderHook(() => useEnergy(), { wrapper: wrapper() });

    await act(async () => {
      await primeira.result.current.deleteTarget.mutateAsync('meta-1');
    });
    expect(escritas).toEqual([{ tabela: 'energy_targets', operacao: 'delete', id: 'meta-1' }]);
  });

  it('excluir sem linha removida tambem falha', async () => {
    montar([], { linhas: [] });
    const { result } = renderHook(() => useEnergy(), { wrapper: wrapper() });

    await act(async () => {
      await expect(result.current.deleteTarget.mutateAsync('meta-1')).rejects.toThrow(/permiss/i);
    });
  });
});
