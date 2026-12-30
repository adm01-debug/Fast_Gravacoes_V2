import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/errorHandling', () => ({
  showErrorToast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useABCActivityMutations } from './useABCActivityMutations';
import { supabase } from '@/integrations/supabase/client';
import { showErrorToast } from '@/lib/errorHandling';
import { toast } from 'sonner';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

interface FromOptions {
  insertResult?: { data?: unknown; error?: unknown };
  updateResult?: { data?: unknown; error?: unknown };
}

function mockActivitiesTable(opts: FromOptions = {}) {
  const insertMaybeSingle = vi.fn().mockResolvedValue(
    opts.insertResult ?? { data: { id: 'atividade-nova' }, error: null },
  );
  const insertSelect = vi.fn(() => ({ maybeSingle: insertMaybeSingle }));
  const insert = vi.fn(() => ({ select: insertSelect }));

  const updateMaybeSingle = vi.fn().mockResolvedValue(
    opts.updateResult ?? { data: { id: 'atividade-1' }, error: null },
  );
  const updateSelect = vi.fn(() => ({ maybeSingle: updateMaybeSingle }));
  const updateEq = vi.fn(() => ({ select: updateSelect }));
  const update = vi.fn(() => ({ eq: updateEq }));

  const from = vi.fn((table: string) => {
    if (table !== 'abc_activities') throw new Error(`tabela inesperada: ${table}`);
    return { insert, update };
  });
  (supabase.from as unknown as ReturnType<typeof vi.fn>).mockImplementation(from);

  return { from, insert, insertSelect, update, updateEq, updateSelect };
}

const entrada = {
  name: 'Gravação a laser',
  description: 'Etapa nova de produção',
  cost_driver: 'machine_hours',
  technique_id: 'laser',
};

describe('useABCActivityMutations - cadastro de atividade ABC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('insere a atividade em abc_activities com nome, direcionador, técnica e descrição', async () => {
    const mocks = mockActivitiesTable();

    const { result } = renderHook(() => useABCActivityMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.createActivity.mutateAsync(entrada);
    });

    expect(mocks.from).toHaveBeenCalledWith('abc_activities');
    expect(mocks.insert).toHaveBeenCalledWith(entrada);
    // Sem .select('id') nao ha como saber se a linha entrou (RLS devolve 0 linhas).
    expect(mocks.insertSelect).toHaveBeenCalledWith('id');
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it('edita a atividade existente pelo id', async () => {
    const mocks = mockActivitiesTable();

    const { result } = renderHook(() => useABCActivityMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.updateActivity.mutateAsync({ id: 'atividade-1', ...entrada });
    });

    expect(mocks.update).toHaveBeenCalledWith(entrada);
    expect(mocks.updateEq).toHaveBeenCalledWith('id', 'atividade-1');
    expect(mocks.updateSelect).toHaveBeenCalledWith('id');
  });

  it('não confirma edição quando a RLS devolve 0 linhas sem erro', async () => {
    mockActivitiesTable({ updateResult: { data: null, error: null } });

    const { result } = renderHook(() => useABCActivityMutations(), { wrapper: createWrapper() });

    await expect(
      result.current.updateActivity.mutateAsync({ id: 'atividade-1', ...entrada }),
    ).rejects.toThrow(/coordenador/i);

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('desativa a atividade em vez de apagar (abc_job_costs referencia a linha)', async () => {
    const mocks = mockActivitiesTable();

    const { result } = renderHook(() => useABCActivityMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.deactivateActivity.mutateAsync('atividade-1');
    });

    expect(mocks.update).toHaveBeenCalledWith({ is_active: false });
    expect(mocks.updateEq).toHaveBeenCalledWith('id', 'atividade-1');
  });
});
