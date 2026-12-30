import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryConfig';
import React from 'react';
import type { RealtimeMock } from '@/test/realtimeMock';
import { assertNonNull } from '@/test/assertNonNull';

const holder = vi.hoisted(() => ({
  getAllMock: vi.fn(),
  realtime: null as RealtimeMock | null,
}));

vi.mock('../services/jobsService', () => ({
  jobsService: {
    getAll: (...args: unknown[]) => holder.getAllMock(...args),
    updateStatus: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../services/techniquesService', () => ({
  techniquesService: { getAll: vi.fn().mockResolvedValue([]) },
}));

vi.mock('@/integrations/supabase/client', async () => {
  const { createRealtimeMock } = await import('@/test/realtimeMock');
  holder.realtime = createRealtimeMock();
  return { supabase: holder.realtime.supabase };
});

import {
  useJobs,
  useRecentJobs,
  useUpdateJobStatus,
  useDeleteJob,
  __resetJobsRealtimeCoalescingForTests,
} from './useJobs';

function makeWrapper(client: QueryClient) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

describe('useJobs — Realtime invalidation', () => {
  beforeEach(() => {
    holder.getAllMock.mockReset();
    holder.getAllMock.mockResolvedValue([{ id: 'j1', status: 'queue' }]);
    assertNonNull(holder.realtime, 'realtime').removeChannel.mockClear();
    // Discard handlers captured by a previous test in this file — the mock
    // never simulates real unsubscription, so stale handlers would otherwise
    // double-fire alongside this test's own handler (see RealtimeMock.reset).
    assertNonNull(holder.realtime, 'realtime').reset();
    // A janela de agrupamento e estado de modulo: sem zerar, um timer pendente
    // de um caso engoliria o evento do caso seguinte.
    __resetJobsRealtimeCoalescingForTests();
  });



  it('refetches when a Realtime postgres_changes event arrives', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = makeWrapper(client);

    const { result } = renderHook(() => useJobs(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(holder.getAllMock).toHaveBeenCalledTimes(1);

    expect(assertNonNull(holder.realtime, 'realtime').hasHandler).toBe(true);
    act(() => assertNonNull(holder.realtime, 'realtime').emit({ eventType: 'INSERT' }));

    await waitFor(() => expect(holder.getAllMock).toHaveBeenCalledTimes(2));
  });

  // Etapa 180 (PERF-04): uma operacao em lote emite um postgres_changes por
  // linha. Antes, cada evento disparava tres invalidacoes e, como
  // `invalidateQueries` cancela e refaz a busca em andamento, a rajada virava
  // uma releitura da tabela inteira por evento.
  it('agrupa a rajada de eventos de tempo real numa unica releitura', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = makeWrapper(client);

    renderHook(() => useJobs(), { wrapper });
    await waitFor(() => expect(holder.getAllMock).toHaveBeenCalledTimes(1));

    const realtime = assertNonNull(holder.realtime, 'realtime');
    act(() => {
      for (let i = 0; i < 8; i++) realtime.emit({ eventType: 'UPDATE' });
    });

    await waitFor(() => expect(holder.getAllMock).toHaveBeenCalledTimes(2));
    // A janela de agrupamento ja fechou: nenhuma releitura atrasada chega depois.
    await new Promise(r => setTimeout(r, 400));
    expect(holder.getAllMock).toHaveBeenCalledTimes(2);
  });

  // Etapa 180 (PERF-04): o criterio do enunciado e "um evento de tempo real
  // deve gerar UMA requisicao". O caso normal do aplicativo e varios consumidores
  // de `useJobs` montados na mesma tela (AlertsDashboard monta 4,
  // EfficiencyDashboard 3, Index registra 6 widgets): o canal e compartilhado e
  // faz fanout do mesmo evento para cada consumidor, entao a deduplicacao tem de
  // viver em escopo de modulo. Com ela por instancia (useRef), cada consumidor
  // agendava a sua propria invalidacao e um evento virava N releituras.
  it('um evento gera uma unica releitura com 4 consumidores montados', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = makeWrapper(client);

    renderHook(
      () => {
        useJobs();
        useJobs();
        useJobs();
        useJobs();
      },
      { wrapper },
    );
    await waitFor(() => expect(holder.getAllMock).toHaveBeenCalledTimes(1));

    const realtime = assertNonNull(holder.realtime, 'realtime');
    // Um unico canal compartilhado para os 4 consumidores.
    expect(realtime.handlerCount).toBe(1);

    act(() => realtime.emit({ eventType: 'UPDATE' }));

    // 1 chamada inicial + 1 releitura do evento. Sem a deduplicacao em escopo de
    // modulo, os 4 consumidores somavam 4 releituras (5 chamadas no total).
    await waitFor(() => expect(holder.getAllMock).toHaveBeenCalledTimes(2));
    await new Promise(r => setTimeout(r, 400));
    expect(holder.getAllMock).toHaveBeenCalledTimes(2);
  });

  // Guarda da remocao da invalidacao de JOBS_RECENT: ['jobs'] e' prefixo de
  // ['jobs', 'recent'], entao a chave da listagem ja atinge as OS recentes.
  it('a invalidacao da listagem tambem atinge a consulta de OS recentes', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = makeWrapper(client);
    const recentFn = vi.fn().mockResolvedValue([]);

    renderHook(
      () => {
        useJobs();
        return useQuery({ queryKey: QUERY_KEYS.JOBS_RECENT, queryFn: recentFn });
      },
      { wrapper },
    );
    await waitFor(() => expect(recentFn).toHaveBeenCalledTimes(1));

    act(() => assertNonNull(holder.realtime, 'realtime').emit({ eventType: 'INSERT' }));

    await waitFor(() => expect(recentFn).toHaveBeenCalledTimes(2));
  });

  // N80: as mutacoes invalidam so ['jobs'] e a listagem paginada; a consulta de
  // OS recentes (['jobs', 'recent']) e atingida pelo prefixo, sem 3a chamada.
  it.each([
    ['useUpdateJobStatus', () => useUpdateJobStatus(), { jobId: 'j1', status: 'ready' }],
    ['useDeleteJob', () => useDeleteJob(), 'j1'],
  ] as const)('%s invalida a consulta de OS recentes pelo prefixo de JOBS', async (_nome, useHook, vars) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = makeWrapper(client);
    const recentFn = vi.fn().mockResolvedValue([]);
    const spy = vi.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(
      () => {
        useQuery({ queryKey: QUERY_KEYS.JOBS_RECENT, queryFn: recentFn });
        return useHook();
      },
      { wrapper },
    );
    await waitFor(() => expect(recentFn).toHaveBeenCalledTimes(1));

    await act(async () => {
      await (result.current.mutateAsync as (v: unknown) => Promise<unknown>)(vars);
    });

    await waitFor(() => expect(recentFn).toHaveBeenCalledTimes(2));
    const chaves = spy.mock.calls.map(c => JSON.stringify(c[0]?.queryKey));
    expect(chaves).toContain(JSON.stringify(QUERY_KEYS.JOBS));
    expect(chaves).not.toContain(JSON.stringify(QUERY_KEYS.JOBS_RECENT));
  });

  it('useRecentJobs lê só o recorte recente e se atualiza pelo Realtime', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    renderHook(() => useRecentJobs(), { wrapper: makeWrapper(client) });
    await waitFor(() => expect(holder.getAllMock).toHaveBeenCalledWith({ recentOnly: true }));

    act(() => assertNonNull(holder.realtime, 'realtime').emit({ eventType: 'UPDATE' }));

    await waitFor(() => expect(holder.getAllMock).toHaveBeenCalledTimes(2));
    expect(holder.getAllMock).toHaveBeenLastCalledWith({ recentOnly: true });
    expect(client.getQueryData(QUERY_KEYS.JOBS_RECENT)).toEqual([{ id: 'j1', status: 'queue' }]);
  });

  it('chama removeChannel no unmount e ignora eventos posteriores', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = makeWrapper(client);

    const { unmount } = renderHook(() => useJobs(), { wrapper });
    await waitFor(() => expect(holder.getAllMock).toHaveBeenCalledTimes(1));
    expect(assertNonNull(holder.realtime, 'realtime').removeChannel).not.toHaveBeenCalled();

    unmount();

    expect(assertNonNull(holder.realtime, 'realtime').removeChannel).toHaveBeenCalledTimes(1);

    const callsBefore = holder.getAllMock.mock.calls.length;
    act(() => assertNonNull(holder.realtime, 'realtime').emit({ eventType: 'INSERT' }));
    await new Promise(r => setTimeout(r, 50));
    expect(holder.getAllMock.mock.calls.length).toBe(callsBefore);
  });
});
