import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

import { usePackagingSlaServer, type ServerSlaItem } from './usePackagingSlaServer';

const item = (id: string, sobrescreve: Partial<ServerSlaItem['settings']> = {}): ServerSlaItem => ({
  id,
  task: { status: 'packaging', created_at: '2026-01-01T10:00:00Z', started_at: '2026-01-01T11:00:00Z', completed_at: null },
  settings: {
    id: '', package_types: [], defect_reasons: [], weight_unit: 'kg',
    sla_triage_hours: 4, sla_packaging_hours: 8, sla_total_hours: 24, warning_threshold_pct: 75,
    ...sobrescreve,
  } as ServerSlaItem['settings'],
});

function renderizar(items: ServerSlaItem[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => usePackagingSlaServer(items), {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client }, children),
  });
}

const linha = (level: string) => ({ level, elapsed_hours: '9.5', sla_hours: '8', progress_pct: '119' });

describe('usePackagingSlaServer', () => {
  beforeEach(() => rpc.mockReset());

  it('envia à RPC o SLA efetivo de cada tarefa e converte os números', async () => {
    rpc.mockResolvedValue({ data: [linha('overdue')], error: null });

    const { result } = renderizar([item('t1', { sla_packaging_hours: 2 })]);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(rpc).toHaveBeenCalledWith('packaging_task_sla_status', {
      _created_at: '2026-01-01T10:00:00Z',
      _started_at: '2026-01-01T11:00:00Z',
      _status: 'packaging',
      _sla_triage: 4,
      _sla_packaging: 2,
      _sla_total: 24,
      _warn_pct: 75,
    });
    expect(result.current.data?.get('t1')).toEqual({
      level: 'overdue', elapsedHours: 9.5, slaHours: 8, progressPct: 119,
    });
  });

  it('falha ou nível desconhecido deixa a tarefa fora do mapa, sem derrubar as outras', async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: { message: 'timeout' } })
      .mockResolvedValueOnce({ data: [linha('desconhecido')], error: null })
      .mockResolvedValueOnce({ data: [linha('warning')], error: null });

    const { result } = renderizar([item('t1'), item('t2'), item('t3')]);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect([...(result.current.data?.keys() ?? [])]).toEqual(['t3']);
  });

  it('não consulta o banco sem tarefas', () => {
    const { result } = renderizar([]);

    expect(result.current.fetchStatus).toBe('idle');
    expect(rpc).not.toHaveBeenCalled();
  });
});
