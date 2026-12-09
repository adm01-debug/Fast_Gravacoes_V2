import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: vi.fn(),
  usePresenceChannel: vi.fn(() => null),
  __resetRealtimeRegistryForTests: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

// useLogistics assina `supabase_realtime` (etapa 298): canal mockado sem rede.
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    channel: vi.fn(() => {
      const ch: Record<string, unknown> = {};
      ch.on = vi.fn(() => ch);
      ch.subscribe = vi.fn(() => ch);
      ch.unsubscribe = vi.fn(() => ch);
      return ch;
    }),
    removeChannel: vi.fn(),
  },
}));

import { useLogistics, DbShipment } from './useLogistics';
import { supabase } from '@/integrations/supabase/client';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

interface FromOptions {
  providers?: unknown[];
  shipments?: unknown[];
  insertResult?: { data?: unknown; error?: unknown };
  jobsUpdateError?: unknown;
  shipmentLookup?: { job_id: string | null } | null;
  updateError?: unknown;
  shipmentStatusRpc?: 'ok' | 'blocked';
  rpcUpdateError?: unknown;
}

function mockSupabaseFrom(opts: FromOptions = {}) {
  // shipping_providers
  const providersOrder = vi.fn().mockResolvedValue({ data: opts.providers ?? [], error: null });
  // F-169: sem .eq('is_active') — a listagem e completa.
  const providersSelect = vi.fn(() => ({ order: providersOrder }));

  // shipments (list)
  const shipmentsLimit = vi.fn().mockResolvedValue({ data: opts.shipments ?? [], error: null });
  const shipmentsOrder = vi.fn(() => ({ limit: shipmentsLimit }));
  const shipmentsListSelect = vi.fn(() => ({ order: shipmentsOrder }));

  // shipments insert -> .insert(data).select().single()
  const insertSingle = vi.fn().mockResolvedValue(opts.insertResult ?? { data: { id: 'ship-1' }, error: null });
  const insertSelect = vi.fn(() => ({ single: insertSingle }));
  const shipmentsInsert = vi.fn(() => ({ select: insertSelect }));

  // shipments update -> .update(data).eq('id', id)
  const shipmentsUpdateEq = vi.fn().mockResolvedValue({ error: opts.updateError ?? null });
  const shipmentsUpdate = vi.fn(() => ({ eq: shipmentsUpdateEq }));

  // shipments lookup by id (inside updateShipment, to sync job status) -> .select('job_id').eq('id', id).single()
  const lookupSingle = vi.fn().mockResolvedValue({ data: opts.shipmentLookup ?? null, error: null });
  const lookupEq = vi.fn(() => ({ single: lookupSingle }));

  const shipmentsSelect = vi.fn((columns?: string) => {
    if (columns === 'job_id') return { eq: lookupEq };
    return { order: shipmentsOrder };
  });

  // jobs update -> .update({...}).eq('id', jobId)
  const jobsUpdateEq = vi.fn().mockResolvedValue({ error: opts.jobsUpdateError ?? null });
  const jobsUpdate = vi.fn(() => ({ eq: jobsUpdateEq }));

  // RPC update_shipment_status (F-010): default 'ok' a menos que o teste configure blocked.
  const rpcResult = opts.shipmentStatusRpc === 'blocked' ? 'blocked' : 'ok';
  const rpcFn = vi.fn().mockResolvedValue({ data: rpcResult, error: opts.rpcUpdateError ?? null });
  // F-159: arquivamento por RPC (soft delete).
  const archiveFn = vi.fn().mockResolvedValue({ data: null, error: null });
  (supabase.rpc as unknown as Mock).mockImplementation((fnName: string, args: Record<string, unknown>) => {
    if (fnName === 'update_shipment_status') return rpcFn(args);
    if (fnName === 'archive_shipment') return archiveFn(args);
    throw new Error(`rpc inesperada: ${fnName}`);
  });

  (supabase.from as unknown as Mock).mockImplementation((table: string) => {
    if (table === 'shipping_providers') return { select: providersSelect };
    if (table === 'shipments') return { select: shipmentsSelect, insert: shipmentsInsert, update: shipmentsUpdate };
    if (table === 'jobs') return { update: jobsUpdate };
    throw new Error(`tabela inesperada: ${table}`);
  });

  return {
    providersOrder,
    shipmentsOrder, shipmentsInsert, insertSelect, insertSingle,
    shipmentsUpdate, shipmentsUpdateEq, lookupEq, lookupSingle,
    jobsUpdate, jobsUpdateEq, rpcFn, archiveFn,
  };
}

describe('useLogistics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('busca todas as transportadoras, ordenadas por nome (F-169)', async () => {
    const mocks = mockSupabaseFrom({ providers: [{ id: 'p1', name: 'Correios', is_active: true }] });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    // F-169: a lista completa (inclusive inativas) alimenta a aba de gestao.
    expect(mocks.providersOrder).toHaveBeenCalledWith('name');
    expect(result.current.providers.data).toEqual([{ id: 'p1', name: 'Correios', is_active: true }]);
  });

  it('busca envios com transportadora e job vinculados, mais recentes primeiro', async () => {
    mockSupabaseFrom({ shipments: [{ id: 's1' }] });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.shipments.isSuccess).toBe(true));

    expect(result.current.shipments.data).toEqual([{ id: 's1' }]);
  });

  it('cria um envio removendo campos de relação (provider/job) antes de inserir e sincroniza o job vinculado', async () => {
    const mocks = mockSupabaseFrom({ insertResult: { data: { id: 'ship-9' }, error: null } });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    const input: Partial<DbShipment> = {
      job_id: 'job-1',
      status: 'pending',
      provider: { id: 'p1', name: 'Correios', contact_info: null, is_active: true, created_at: '2024-01-01' },
      job: { id: 'job-1', order_number: 'OS-1', client: 'Cliente X' },
    };

    await act(async () => {
      await result.current.createShipment.mutateAsync(input);
    });

    expect(mocks.shipmentsInsert).toHaveBeenCalledWith({ job_id: 'job-1', status: 'pending' });
    expect(mocks.jobsUpdate).toHaveBeenCalledWith({ shipment_id: 'ship-9', shipping_status: 'pending' });
    expect(mocks.jobsUpdateEq).toHaveBeenCalledWith('id', 'job-1');
  });

  it('cria um envio sem job_id e não sincroniza nenhum job', async () => {
    const mocks = mockSupabaseFrom({});

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    await act(async () => {
      await result.current.createShipment.mutateAsync({ status: 'pending' });
    });

    expect(mocks.jobsUpdate).not.toHaveBeenCalled();
  });

  it('falha ao vincular o job após criar o envio é sucesso parcial (não convida a recriar e duplicar)', async () => {
    const { toast } = await import('sonner');
    mockSupabaseFrom({
      insertResult: { data: { id: 'ship-7' }, error: null },
      jobsUpdateError: { message: 'permission denied' },
    });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    let out: { shipment: { id: string }; jobSyncError: string | null } | undefined;
    await act(async () => {
      out = await result.current.createShipment.mutateAsync({ job_id: 'job-1', status: 'pending' });
    });

    expect(out?.shipment.id).toBe('ship-7');
    expect(out?.jobSyncError).toContain('job-1');
    expect(toast.warning).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('propaga erro do Supabase ao criar um envio', async () => {
    mockSupabaseFrom({ insertResult: { data: null, error: new Error('violação de constraint') } });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    await expect(result.current.createShipment.mutateAsync({ status: 'pending' })).rejects.toThrow(
      'violação de constraint'
    );
  });

  it('atualiza um envio removendo campos de relação e sincroniza o status do job quando o envio está vinculado', async () => {
    const mocks = mockSupabaseFrom({ shipmentLookup: { job_id: 'job-2' } });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    const input: Partial<DbShipment> = {
      status: 'delivered',
      provider: { id: 'p1', name: 'Correios', contact_info: null, is_active: true, created_at: '2024-01-01' },
      job: null,
    };

    await act(async () => {
      await result.current.updateShipment.mutateAsync({ id: 'ship-1', data: input });
    });

    expect(mocks.rpcFn).toHaveBeenCalledWith({ p_shipment_id: 'ship-1', p_status: 'delivered', p_reason: null });
    // status foi tratado pela RPC: o patch de colunas não inclui status
    expect(mocks.shipmentsUpdate).not.toHaveBeenCalled();
    expect(mocks.lookupEq).toHaveBeenCalledWith('id', 'ship-1');
    expect(mocks.jobsUpdate).toHaveBeenCalledWith({ shipping_status: 'delivered' });
    expect(mocks.jobsUpdateEq).toHaveBeenCalledWith('id', 'job-2');
  });

  it('não sincroniza job quando o status não muda na atualização do envio', async () => {
    const mocks = mockSupabaseFrom({});

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    await act(async () => {
      await result.current.updateShipment.mutateAsync({ id: 'ship-1', data: { notes: 'atualização de observação' } });
    });

    expect(mocks.rpcFn).not.toHaveBeenCalled();
    expect(mocks.shipmentsUpdate).toHaveBeenCalledWith({ notes: 'atualização de observação' });
    expect(mocks.shipmentsUpdateEq).toHaveBeenCalledWith('id', 'ship-1');
    expect(mocks.lookupEq).not.toHaveBeenCalled();
    expect(mocks.jobsUpdate).not.toHaveBeenCalled();
  });

  it('não sincroniza job quando o envio vinculado não possui job_id (envio avulso)', async () => {
    const mocks = mockSupabaseFrom({ shipmentLookup: { job_id: null } });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    await act(async () => {
      await result.current.updateShipment.mutateAsync({ id: 'ship-1', data: { status: 'in_transit' } });
    });

    expect(mocks.rpcFn).toHaveBeenCalledWith({ p_shipment_id: 'ship-1', p_status: 'in_transit', p_reason: null });
    expect(mocks.jobsUpdate).not.toHaveBeenCalled();
  });

  it('propaga erro do Supabase ao atualizar um envio', async () => {
    mockSupabaseFrom({ rpcUpdateError: new Error('envio não encontrado') });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    await expect(
      result.current.updateShipment.mutateAsync({ id: 'ship-404', data: { status: 'cancelled' } })
    ).rejects.toThrow('envio não encontrado');
  });

  it('bloqueia o despacho quando o job tem packaging_task em espera (F-010)', async () => {
    const mocks = mockSupabaseFrom({ shipmentStatusRpc: 'blocked', shipmentLookup: { job_id: 'job-2' } });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    await result.current.updateShipment.mutateAsync({ id: 'ship-1', data: { status: 'in_transit' } });

    expect(mocks.rpcFn).toHaveBeenCalledWith({ p_shipment_id: 'ship-1', p_status: 'in_transit', p_reason: null });
    // bloqueado: não altera colunas e não sincroniza o job
    expect(mocks.shipmentsUpdate).not.toHaveBeenCalled();
    expect(mocks.lookupEq).not.toHaveBeenCalled();
    expect(mocks.jobsUpdate).not.toHaveBeenCalled();
  });

  it('bloqueia o despacho sem persistir metadados enviados junto (F-010)', async () => {
    const mocks = mockSupabaseFrom({ shipmentStatusRpc: 'blocked', shipmentLookup: { job_id: 'job-2' } });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.providers.isSuccess).toBe(true));

    const res = await result.current.updateShipment.mutateAsync({
      id: 'ship-1',
      data: { status: 'in_transit', tracking_code: 'ABC123', notes: 'atualização de observação' },
    });

    // retido: nada é gravado (nem rastreio, nem observação) — a edição fica
    // parcial apenas no formulário, não no banco.
    expect(res).toEqual({ blocked: true });
    expect(mocks.rpcFn).toHaveBeenCalledWith({ p_shipment_id: 'ship-1', p_status: 'in_transit', p_reason: null });
    expect(mocks.shipmentsUpdate).not.toHaveBeenCalled();
    expect(mocks.lookupEq).not.toHaveBeenCalled();
    expect(mocks.jobsUpdate).not.toHaveBeenCalled();
  });

  it('arquiva o envio por RPC em vez de apagar historico (F-159)', async () => {
    const mocks = mockSupabaseFrom({ shipments: [{ id: 'ship-1' }] });

    const { result } = renderHook(() => useLogistics(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.shipments.isSuccess).toBe(true));

    await result.current.archiveShipment.mutateAsync({ id: 'ship-1', archived: true });

    expect(mocks.archiveFn).toHaveBeenCalledWith({ p_shipment_id: 'ship-1', p_archived: true });
    // nunca DELETE: a lista continua existindo e o registro sai por archived_at
    expect(mocks.shipmentsUpdate).not.toHaveBeenCalled();
  });
});
