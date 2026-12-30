import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useBackupFreshness } from './useBackupFreshness';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  logError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));

vi.mock('@/lib/logger', () => ({ logger: { error: mocks.logError } }));

type Resultado = { data: unknown; error: { message: string } | null };

function consulta(resultado: Resultado) {
  const builder: Record<string, unknown> = {
    select: () => builder,
    order: () => builder,
    limit: () => Promise.resolve(resultado),
  };
  return builder;
}

const frescorRpc = {
  ok: true,
  status: 'em_dia',
  ultimo_backup: '2026-12-17T06:30:00Z',
  idade_dias: 0,
};

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useBackupFreshness', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({ data: frescorRpc, error: null });
  });

  it('entrega as tabelas que ficaram de fora na última execução', async () => {
    mocks.from.mockReturnValue(
      consulta({ data: [{ truncated_tables: ['jobs', 'job_items'] }], error: null }),
    );

    const { result } = renderHook(() => useBackupFreshness(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mocks.from).toHaveBeenCalledWith('backup_logs');
    expect(result.current.data?.status).toBe('em_dia');
    expect(result.current.data?.tabelas_incompletas).toEqual(['jobs', 'job_items']);
  });

  it('trata execução sem truncamento como cópia completa', async () => {
    mocks.from.mockReturnValue(consulta({ data: [{ truncated_tables: null }], error: null }));

    const { result } = renderHook(() => useBackupFreshness(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.tabelas_incompletas).toEqual([]);
  });

  it('mantém o frescor e marca a completude como desconhecida quando backup_logs nega a leitura', async () => {
    mocks.from.mockReturnValue(
      consulta({ data: null, error: { message: 'permission denied' } }),
    );

    const { result } = renderHook(() => useBackupFreshness(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.status).toBe('em_dia');
    expect(result.current.data?.tabelas_incompletas).toBeNull();
    expect(mocks.logError).toHaveBeenCalled();
  });
});
