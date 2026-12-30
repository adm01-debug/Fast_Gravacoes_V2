/** Leituras e escritas que `useRateLimitLogs.test.ts` (bloqueio ativo e sessão) não cobre. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import {
  useBlockedIPsHistory,
  useBlockIP,
  useCreateRateLimitSetting,
  useDeleteRateLimitSetting,
  useRateLimitLogs,
  useRateLimitSettings,
  useSecurityEvents,
  useUnblockIP,
  useUpdateRateLimitSetting,
} from './useRateLimitLogs';

const { banco, toastSuccess, erroExibido } = vi.hoisted(() => ({
  banco: {
    respostas: [] as Array<{ data?: unknown; error?: unknown }>,
    chamadas: [] as Array<{ tabela: string; metodo: string; argumentos: unknown[] }>,
  },
  toastSuccess: vi.fn(),
  erroExibido: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'admin-1' } } }) },
    from: (tabela: string) => {
      const consulta: Record<string, unknown> = {};
      for (const metodo of ['select', 'order', 'limit', 'or', 'eq', 'insert', 'update', 'delete', 'single']) {
        consulta[metodo] = (...argumentos: unknown[]) => {
          banco.chamadas.push({ tabela, metodo, argumentos });
          return consulta;
        };
      }
      consulta.then = (ok: (v: unknown) => unknown, falha: (e: unknown) => unknown) =>
        Promise.resolve(banco.respostas.shift() ?? { data: [], error: null }).then(ok, falha);
      return consulta;
    },
  },
}));

vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: vi.fn() } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: erroExibido }));

function renderizar<T>(hook: () => T) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return renderHook(hook, {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

const argumentosDe = (metodo: string) => banco.chamadas.filter((c) => c.metodo === metodo).map((c) => c.argumentos);

describe('useRateLimitLogs: leituras', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    banco.respostas = [];
    banco.chamadas = [];
  });

  it.each([
    ['rate_limit_logs', () => useRateLimitLogs(5)],
    ['blocked_ips', () => useBlockedIPsHistory(5)],
    ['rate_limit_settings', () => useRateLimitSettings()],
  ])('lê %s e expõe o erro', async (tabela, hook) => {
    banco.respostas = [{ data: [{ id: '1' }], error: null }];
    const ok = renderizar(hook);
    await waitFor(() => expect(ok.result.current.data).toEqual([{ id: '1' }]));
    expect(banco.chamadas[0]?.tabela).toBe(tabela);

    banco.respostas = [{ data: null, error: { message: 'negado' } }];
    const falha = renderizar(hook);
    await waitFor(() => expect(falha.result.current.isError).toBe(true));
  });

  it('pagina eventos de segurança por (created_at, id) sem repetir linha', async () => {
    const evento = (id: string, created_at: string) => ({ id, created_at });
    banco.respostas = [
      { data: [evento('b', '2026-01-02'), evento('a', '2026-01-01')], error: null },
      { data: [evento('a', '2026-01-01')], error: null },
    ];
    const { result } = renderizar(() => useSecurityEvents(2));
    await waitFor(() => expect(result.current.data).toHaveLength(2));
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(result.current.hasNextPage).toBe(false));
    expect(result.current.data?.map((e) => e.id)).toEqual(['b', 'a']);
    expect(String(argumentosDe('or')[0]?.[0])).toContain('2026-01-01');
  });
});

describe('useRateLimitLogs: escritas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    banco.respostas = [];
    banco.chamadas = [];
  });

  it('bloqueia o IP com motivo e validade', async () => {
    const { result } = renderizar(() => useBlockIP());
    await act(async () => {
      await result.current.mutateAsync({ ipAddress: '10.0.0.9', reason: 'abuso', expiresAt: '2026-02-01' });
    });

    expect(argumentosDe('insert')[0]?.[0]).toEqual({
      ip_address: '10.0.0.9',
      reason: 'abuso',
      is_permanent: false,
      expires_at: '2026-02-01',
    });
    expect(toastSuccess).toHaveBeenCalledWith('IP bloqueado com sucesso');
  });

  it('desbloquear registra quem desbloqueou', async () => {
    const { result } = renderizar(() => useUnblockIP());
    await act(async () => {
      await result.current.mutateAsync('b1');
    });

    expect(argumentosDe('update')[0]?.[0]).toMatchObject({ unblocked_by: 'admin-1' });
    expect(argumentosDe('eq')[0]).toEqual(['id', 'b1']);
  });

  it('atualiza, cria e apaga configuração de limite', async () => {
    const atualizar = renderizar(() => useUpdateRateLimitSetting());
    const criar = renderizar(() => useCreateRateLimitSetting());
    const apagar = renderizar(() => useDeleteRateLimitSetting());

    await act(async () => {
      await atualizar.result.current.mutateAsync({ id: 's1', max_requests: 9 });
      await criar.result.current.mutateAsync({
        endpoint_pattern: '/x',
        max_requests: 1,
        window_seconds: 60,
        block_duration_minutes: 5,
        is_active: true,
      });
      await apagar.result.current.mutateAsync('s1');
    });

    expect(argumentosDe('update')[0]?.[0]).toMatchObject({ max_requests: 9, updated_at: expect.any(String) });
    expect(argumentosDe('insert')[0]?.[0]).toMatchObject({ endpoint_pattern: '/x', created_by: 'admin-1' });
    expect(argumentosDe('delete')).toHaveLength(1);
    expect(toastSuccess.mock.calls.map(([m]) => m)).toEqual([
      'Configuração atualizada',
      'Configuração criada',
      'Configuração removida',
    ]);
  });

  it.each([
    ['Erro ao bloquear IP', () => useBlockIP(), { ipAddress: '1.1.1.1', reason: 'x' }],
    ['Erro ao desbloquear IP', () => useUnblockIP(), 'b1'],
    ['Erro ao atualizar configuração', () => useUpdateRateLimitSetting(), { id: 's1' }],
    ['Erro ao criar configuração', () => useCreateRateLimitSetting(), {}],
    ['Erro ao remover configuração', () => useDeleteRateLimitSetting(), 's1'],
  ])('%s quando o banco recusa', async (mensagem, hook, entrada) => {
    const erro = { message: 'negado pela RLS' };
    banco.respostas = [{ data: null, error: erro }];
    const { result } = renderizar(hook as () => { mutateAsync: (v: unknown) => Promise<unknown> });

    await act(async () => {
      await expect(result.current.mutateAsync(entrada)).rejects.toEqual(erro);
    });

    expect(erroExibido).toHaveBeenCalledWith(erro, mensagem);
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
