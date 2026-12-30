import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { toast } from 'sonner';
import { amostrasValidas, useSPCMutations, type SPCMeasurement } from './useSPC';

/**
 * A.9.9: "Anular amostra" fazia DELETE em spc_measurements, mas a tabela só tem
 * policy de SELECT/INSERT — o PostgREST devolve 0 linhas sem erro e a tela
 * anunciava "Amostra anulada" com o ponto ainda no gráfico. A anulação agora
 * marca a linha (voided_at/voided_by/void_reason), exige linha afetada e as
 * amostras anuladas saem do gráfico e das contas.
 */
function amostra(over: Partial<SPCMeasurement> = {}): SPCMeasurement {
  return {
    id: 'amostra-1',
    parameter_id: 'param-1',
    job_id: null,
    lot_id: null,
    sample_number: 7,
    values: [10, 10.1],
    mean_value: 10.05,
    range_value: 0.1,
    std_deviation: 0.05,
    is_in_control: true,
    out_of_control_type: null,
    operator_id: null,
    operator_name: null,
    notes: null,
    measured_at: '2026-12-20T10:00:00Z',
    created_at: '2026-12-20T10:00:00Z',
    voided_at: null,
    ...over,
  };
}

const capturado: {
  update: Record<string, unknown> | null;
  tabela: string | null;
  filtros: [string, unknown][];
  resultado: { data: unknown; error: unknown };
} = { update: null, tabela: null, filtros: [], resultado: { data: [], error: null } };

const fromMock = vi.fn();
const getUserMock = vi.fn(async () => ({ data: { user: { id: 'user-1' } } }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (t: string) => fromMock(t), auth: { getUser: () => getUserMock() } },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

function builder(tabela: string) {
  const b: Record<string, unknown> = {};
  Object.assign(b, {
    update(payload: Record<string, unknown>) {
      capturado.tabela = tabela;
      capturado.update = payload;
      capturado.filtros = [];
      return b;
    },
    insert() { return b; },
    select() { return b; },
    eq(col: string, val: unknown) { capturado.filtros.push([col, val]); return b; },
    is(col: string, val: unknown) { capturado.filtros.push([col, val]); return b; },
    async then(resolve: (v: unknown) => void) {
      if (capturado.update) resolve(capturado.resultado);
      else resolve({ data: [], error: null });
    },
  });
  return b;
}

function comClient<T>(cb: (client: QueryClient) => T): T {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return cb(client);
}

function renderMutations() {
  return renderHook(() => useSPCMutations(), {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: comClient((c) => c) }, children),
  });
}

beforeEach(() => {
  capturado.update = null;
  capturado.tabela = null;
  capturado.filtros = [];
  capturado.resultado = { data: [], error: null };
  fromMock.mockReset();
  fromMock.mockImplementation((t: string) => builder(t));
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.warning).mockClear();
});

describe('amostrasValidas', () => {
  it('mantém só as amostras não anuladas', () => {
    const lista = [amostra({ id: 'a' }), amostra({ id: 'b', voided_at: '2026-12-20T11:00:00Z' })];
    expect(amostrasValidas(lista).map((m) => m.id)).toEqual(['a']);
  });
});

describe('anular amostra', () => {
  it('marca a linha em vez de apagar e grava o rastro', async () => {
    capturado.resultado = { data: [{ id: 'amostra-1' }], error: null };
    const { result } = renderMutations();

    await act(async () => {
      await result.current.deleteMeasurement.mutateAsync({ measurement: amostra(), reason: 'instrumento descalibrado' });
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Amostra anulada'));
    expect(capturado.tabela).toBe('spc_measurements');
    expect(capturado.update).toMatchObject({ voided_by: 'user-1', void_reason: 'instrumento descalibrado' });
    expect(capturado.update?.voided_at).toEqual(expect.any(String));
    expect(capturado.filtros).toEqual([
      ['id', 'amostra-1'],
      ['voided_at', null],
    ]);
    // o rastro vai para spc_alerts
    expect(fromMock).toHaveBeenCalledWith('spc_alerts');
  });

  it('falha visível quando nenhuma linha é anulada (sem permissão ou já anulada)', async () => {
    capturado.resultado = { data: [], error: null };
    const { result } = renderMutations();

    await act(async () => {
      await expect(
        result.current.deleteMeasurement.mutateAsync({ measurement: amostra(), reason: 'erro de digitação' }),
      ).rejects.toThrow(/não foi anulada/);
    });

    expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
    expect(fromMock).not.toHaveBeenCalledWith('spc_alerts');
  });
});
