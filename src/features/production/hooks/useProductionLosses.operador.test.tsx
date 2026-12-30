import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useProductionLosses } from './useProductionLosses';
import { JobLossesTab } from '@/components/jobs/JobLossesTab';

interface QueryResult {
  data: unknown;
  error: unknown;
}

interface QueryBuilder {
  select: (...args: unknown[]) => QueryBuilder;
  range: (from: number, to: number) => QueryBuilder;
  eq: (...args: unknown[]) => QueryBuilder;
  gte: (...args: unknown[]) => QueryBuilder;
  lte: (...args: unknown[]) => QueryBuilder;
  in: (...args: unknown[]) => QueryBuilder;
  order: (...args: unknown[]) => QueryBuilder;
  single: () => QueryBuilder;
  insert: (payload: Record<string, unknown>) => QueryBuilder;
  then: (onFulfilled: (result: QueryResult) => unknown, onRejected?: (error: unknown) => unknown) => Promise<unknown>;
}

let lossRows: Record<string, unknown>[] = [];
let profileRows: Record<string, unknown>[] = [];
let insertedPayload: Record<string, unknown> | null = null;
let profilesError: unknown = null;
let lossRowsFetched: Record<string, unknown>[] | null = null;
const rangeCalls: Array<{ offset: number; limit: number }> = [];

function makeBuilder(result: QueryResult, onInsert?: (payload: Record<string, unknown>) => void): QueryBuilder {
  const builder: QueryBuilder = {
    select: () => builder,
    range: (from, to) => {
      rangeCalls.push({ offset: from, limit: to - from + 1 });
      if (lossRowsFetched) {
        return makeBuilder({ data: lossRowsFetched.slice(from, to + 1), error: null });
      }
      return builder;
    },
    eq: () => builder,
    gte: () => builder,
    lte: () => builder,
    in: () => builder,
    order: () => builder,
    single: () => builder,
    insert: (payload) => {
      onInsert?.(payload);
      return builder;
    },
    then: (onFulfilled, onRejected) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return builder;
}

function fromMock(table: string): QueryBuilder {
  if (table === 'profiles') {
    return makeBuilder({ data: profilesError ? null : profileRows, error: profilesError });
  }
  if (table === 'jobs') {
    return makeBuilder({ data: { start_time: '08:00', actual_start_time: null }, error: null });
  }
  return makeBuilder({ data: lossRows, error: null }, (payload) => {
    insertedPayload = payload;
  });
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => fromMock(table) },
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'operador-123' } }),
}));

vi.mock('@/lib/logger', () => ({
  logger: { warn: (...args: unknown[]) => loggerWarn(...args) },
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

const loggerWarn = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

// JobLossesTab consome o hook pelo barrel de features; aqui ele e controlado
// para checar apenas o que a lista mostra.
let lossesHookValue: {
  losses: Array<Record<string, unknown>>;
  isLoading: boolean;
  recordLossAsync: () => Promise<unknown>;
  isRecording: boolean;
};

vi.mock('@/features/production', () => ({
  useProductionLosses: () => lossesHookValue,
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

const baseLoss = {
  id: 'loss-1',
  job_id: 'job-1',
  quantity: 3,
  operator_id: 'operador-123',
  notes: null,
  created_at: '2026-12-01T10:00:00.000Z',
  shift: '1',
  loss_type: 'quality',
  job: null,
};

describe('useProductionLosses - autoria da perda', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lossRows = [];
    profileRows = [];
    insertedPayload = null;
    profilesError = null;
    lossRowsFetched = null;
    rangeCalls.length = 0;
  });

  it('grava a perda com o operador logado', async () => {
    const { result } = renderHook(() => useProductionLosses('job-1'), { wrapper: createWrapper() });

    await result.current.recordLossAsync({
      job_id: 'job-1',
      quantity: 2,
      loss_type: 'quality',
    });

    expect(insertedPayload).not.toBeNull();
    expect(insertedPayload?.operator_id).toBe('operador-123');
  });

  it('resolve o nome do operador em consulta separada', async () => {
    lossRows = [baseLoss];
    profileRows = [{ id: 'operador-123', full_name: 'Maria Souza' }];

    const { result } = renderHook(() => useProductionLosses('job-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.losses).toHaveLength(1));
    expect(result.current.losses?.[0].operator_name).toBe('Maria Souza');
  });

  it('mantem a lista e avisa quando a consulta de perfis falha', async () => {
    lossRows = [baseLoss];
    profilesError = { code: '42501', message: 'permission denied for table profiles' };

    const { result } = renderHook(() => useProductionLosses('job-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.losses).toHaveLength(1));
    expect(result.current.losses?.[0].operator_name).toBeNull();
    expect(loggerWarn).toHaveBeenCalled();
  });

  it('nao derruba a lista quando o perfil do operador nao vem', async () => {
    lossRows = [baseLoss];
    profileRows = [];

    const { result } = renderHook(() => useProductionLosses('job-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.losses).toHaveLength(1));
    expect(result.current.losses?.[0].operator_name).toBeNull();
  });

  it('pagina a leitura das perdas em vez de aceitar o corte de 1000 linhas (A.2.47)', async () => {
    lossRowsFetched = Array.from({ length: 1500 }, (_, i) => ({
      ...baseLoss,
      id: `loss-${i}`,
      operator_id: null,
    }));

    const { result } = renderHook(() => useProductionLosses('job-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.losses).toHaveLength(1500));
    expect(rangeCalls).toEqual([
      { offset: 0, limit: 1000 },
      { offset: 1000, limit: 1000 },
    ]);
  });
});

describe('JobLossesTab - autor na lista', () => {
  beforeEach(() => {
    lossesHookValue = {
      losses: [],
      isLoading: false,
      recordLossAsync: () => Promise.resolve(null),
      isRecording: false,
    };
  });

  it('mostra o nome do operador que registrou a perda', () => {
    lossesHookValue.losses = [{ ...baseLoss, operator_name: 'Maria Souza' }];

    render(React.createElement(JobLossesTab, { jobId: 'job-1' }));

    expect(screen.getByText(/Maria Souza/)).toBeTruthy();
  });

  it('cai no fallback quando a perda nao tem operador', () => {
    lossesHookValue.losses = [{ ...baseLoss, operator_id: null, operator_name: null }];

    render(React.createElement(JobLossesTab, { jobId: 'job-1' }));

    expect(screen.getByText(/Operador não identificado/)).toBeTruthy();
  });
});
