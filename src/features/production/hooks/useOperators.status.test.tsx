import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { useOperators } from './useOperators';

const h = vi.hoisted(() => ({
  linhasAfetadas: [] as Array<{ user_id: string }>,
  auditoria: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      if (tabela === 'operator_status_audit') {
        return { insert: async (linha: unknown) => (h.auditoria(linha), { error: null }) };
      }
      if (tabela === 'profiles') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { full_name: 'Gestor' } }) }) }) };
      }
      // user_roles: como no PostgREST, o UPDATE só devolve linhas quando se pede .select().
      const update = {
        eq: () => update,
        select: async () => ({ data: h.linhasAfetadas, error: null }),
        then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null }),
      };
      return { update: () => update };
    },
  },
}));
vi.mock('sonner', () => ({ toast: { success: h.toastSuccess, error: h.toastError } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, padrao: string) => padrao }) }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'gestor-1' } }) }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));

function desativar() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  const { result } = renderHook(() => useOperators({ enabled: false }), { wrapper });
  act(() => result.current.toggleActive({ operatorId: 'gestor-1', operatorName: 'Gestor', isActive: false }));
}

describe('useOperators - ativar/desativar vínculo', () => {
  beforeEach(() => vi.clearAllMocks());

  it('0 linhas alteradas (RLS): avisa falta de permissão e não grava auditoria', async () => {
    h.linhasAfetadas = [];

    desativar();

    await waitFor(() =>
      expect(h.toastError).toHaveBeenCalledWith('Você não tem permissão para alterar o status deste vínculo.'),
    );
    expect(h.auditoria).not.toHaveBeenCalled();
    expect(h.toastSuccess).not.toHaveBeenCalled();
  });

  it('linha alterada: grava auditoria e confirma', async () => {
    h.linhasAfetadas = [{ user_id: 'gestor-1' }];

    desativar();

    await waitFor(() => expect(h.toastSuccess).toHaveBeenCalled());
    expect(h.auditoria).toHaveBeenCalledWith(expect.objectContaining({ action: 'deactivated' }));
    expect(h.toastError).not.toHaveBeenCalled();
  });
});
