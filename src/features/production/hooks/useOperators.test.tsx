import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useOperators } from './useOperators';

const { banco, sessao, toastSuccess, toastError } = vi.hoisted(() => ({
  banco: {
    lista: { data: [] as unknown, error: null as unknown },
    remover: { data: true as unknown, error: null as unknown },
    atualizar: { error: null as unknown },
    alteradas: { data: [{ user_id: 'op-1' }] as unknown, error: null as unknown },
    auditoria: { error: null as unknown },
    chamadas: [] as Array<{ tabela: string; metodo: string; argumentos: unknown[] }>,
    rpc: [] as unknown[][],
  },
  sessao: { user: { id: 'coord-1' } as { id: string } | null },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      let resposta: unknown = tabela === 'user_roles' ? banco.lista : { data: { full_name: 'Coordenadora' } };
      let atualizouUserRoles = false;
      const consulta: Record<string, unknown> = {};
      for (const metodo of ['select', 'eq', 'update', 'insert', 'maybeSingle']) {
        consulta[metodo] = (...argumentos: unknown[]) => {
          banco.chamadas.push({ tabela, metodo, argumentos });
          if (metodo === 'update') { resposta = banco.atualizar; atualizouUserRoles = tabela === 'user_roles'; }
          if (metodo === 'insert') resposta = banco.auditoria;
          // PostgREST devolve as linhas alteradas quando o update pede .select():
          // é assim que o hook distingue "alterou" de "a RLS barrou".
          if (metodo === 'select' && atualizouUserRoles) {
            resposta = { ...banco.alteradas, error: (banco.atualizar as { error: unknown }).error };
          }
          return consulta;
        };
      }
      consulta.then = (ok: (v: unknown) => unknown, falha: (e: unknown) => unknown) =>
        Promise.resolve(resposta).then(ok, falha);
      return consulta;
    },
    rpc: (...argumentos: unknown[]) => {
      banco.rpc.push(argumentos);
      return Promise.resolve(banco.remover);
    },
  },
}));

vi.mock('@/features/auth', () => ({ useAuth: () => sessao }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_chave: string, padrao: string) => padrao }),
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));

const linha = {
  id: 'papel-1',
  user_id: 'op-1',
  role: 'operator',
  created_at: '2026-01-01T00:00:00Z',
  is_active: null,
  profiles: { full_name: 'Ana', avatar_url: null, phone: '11' },
};

function renderizar(opcoes?: { enabled?: boolean }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return renderHook(() => useOperators(opcoes), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

const auditoriasGravadas = () =>
  banco.chamadas.filter((c) => c.tabela === 'operator_status_audit' && c.metodo === 'insert');

describe('useOperators', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    banco.lista = { data: [linha], error: null };
    banco.remover = { data: true, error: null };
    banco.atualizar = { error: null };
    banco.auditoria = { error: null };
    banco.chamadas = [];
    banco.rpc = [];
    sessao.user = { id: 'coord-1' };
  });

  it('junta o papel com o perfil e trata is_active nulo como ativo', async () => {
    const { result } = renderizar();
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data).toEqual([
      {
        id: 'papel-1',
        user_id: 'op-1',
        role: 'operator',
        full_name: 'Ana',
        avatar_url: null,
        phone: '11',
        created_at: '2026-01-01T00:00:00Z',
        is_active: true,
      },
    ]);
  });

  it('sem sessão ou desligado não consulta o banco', () => {
    renderizar({ enabled: false });
    sessao.user = null;
    renderizar();
    expect(banco.chamadas).toEqual([]);
  });

  it('expõe o erro da leitura', async () => {
    banco.lista = { data: null, error: { message: 'negado' } };
    const { result } = renderizar();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it('remove pela RPC transacional e grava a auditoria com quem removeu', async () => {
    const { result } = renderizar();
    act(() => result.current.removeOperator({ operatorId: 'op-1', operatorName: 'Ana', reason: 'desligamento' }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(banco.rpc).toEqual([['remove_operator', { p_operator_id: 'op-1' }]]);
    expect(auditoriasGravadas()[0]?.argumentos[0]).toMatchObject({
      operator_id: 'op-1',
      action: 'removed',
      performed_by: 'coord-1',
      performed_by_name: 'Coordenadora',
      reason: 'desligamento',
    });
  });

  it('remoção recusada pelo banco mostra erro e não audita', async () => {
    banco.remover = { data: false, error: null };
    const { result } = renderizar();
    act(() => result.current.removeOperator({ operatorId: 'op-1', operatorName: 'Ana' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Erro ao remover operador'));
    expect(auditoriasGravadas()).toEqual([]);
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('desativa o operador mesmo se a auditoria falhar', async () => {
    banco.auditoria = { error: { message: 'sem permissão' } };
    const { result } = renderizar();
    act(() => result.current.toggleActive({ operatorId: 'op-1', operatorName: 'Ana', isActive: false }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Operador desativado', expect.anything()));
    const update = banco.chamadas.find((c) => c.metodo === 'update');
    expect(update).toMatchObject({ tabela: 'user_roles', argumentos: [{ is_active: false }] });
    expect(auditoriasGravadas()[0]?.argumentos[0]).toMatchObject({ action: 'deactivated' });
  });

  it('falha ao reativar mostra erro', async () => {
    banco.atualizar = { error: { message: 'negado' } };
    const { result } = renderizar();
    act(() => result.current.toggleActive({ operatorId: 'op-1', operatorName: 'Ana', isActive: true }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Erro ao alterar status do operador'));
    expect(auditoriasGravadas()).toEqual([]);
  });
});
