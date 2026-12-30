import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/errorHandling', () => ({
  showErrorToast: vi.fn(),
}));

vi.mock('@/features/auth', () => ({
  useRBAC: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useOperatorSkills } from './useOperatorSkills';
import { supabase } from '@/integrations/supabase/client';
import { useRBAC } from '@/features/auth';
import { showErrorToast } from '@/lib/errorHandling';
import { toast } from 'sonner';

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

/** Mock de `supabase.from('operator_skills')`: o SELECT da lista e o DELETE
 *  com `.select('id')` (linhas afetadas). */
function mockFrom(deleteRows: { id: string }[]) {
  const deleteSelect = vi.fn().mockResolvedValue({ data: deleteRows, error: null });
  const listChain: Record<string, unknown> = {};
  listChain.eq = () => listChain;
  listChain.then = (resolve: (value: unknown) => unknown) =>
    Promise.resolve({ data: [{ id: 's1', operator_id: 'op-1', technique_id: 't1', skill_level: 'basic', certified_at: null, expires_at: null }], error: null }).then(resolve);

  vi.mocked(supabase.from).mockReturnValue({
    select: () => listChain,
    delete: () => ({ eq: () => ({ select: deleteSelect }) }),
  } as never);

  return { deleteSelect };
}

describe('useOperatorSkills — remocao barrada pela RLS', () => {
  beforeEach(() => {
    vi.mocked(toast.success).mockClear();
    vi.mocked(showErrorToast).mockClear();
    vi.mocked(useRBAC).mockReturnValue({ isCoordinator: true } as never);
  });

  it('DELETE que volta 0 linhas nao confirma "Competência removida"', async () => {
    mockFrom([]);
    const { result } = renderHook(() => useOperatorSkills('op-1'), { wrapper: makeWrapper() });

    result.current.deleteSkill('s1');

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    const [erro] = vi.mocked(showErrorToast).mock.calls[0];
    expect((erro as Error).message).toContain('Nenhuma competência foi removida');
  });

  it('DELETE que apaga a linha confirma sucesso', async () => {
    mockFrom([{ id: 's1' }]);
    const { result } = renderHook(() => useOperatorSkills('op-1'), { wrapper: makeWrapper() });

    result.current.deleteSkill('s1');

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Competência removida'));
    expect(showErrorToast).not.toHaveBeenCalled();
  });

  it('gestor (sem papel coordinator) nao recebe permissao de gerenciar', async () => {
    vi.mocked(useRBAC).mockReturnValue({ isCoordinator: false } as never);
    mockFrom([]);
    const { result } = renderHook(() => useOperatorSkills('op-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canManageSkills).toBe(false);
  });
});
