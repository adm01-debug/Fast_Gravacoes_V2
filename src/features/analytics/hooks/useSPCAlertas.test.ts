import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), auth: { getUser: vi.fn() } },
}));

vi.mock('@/lib/errorHandling', () => ({
  showErrorToast: vi.fn(),
}));

import { useSPCMutations, useSPCAlerts } from './useSPC';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

// Parametro com UCL 10: a media 20 estoura o limite superior.
const paramForaDeControle = {
  upper_control_limit: 10,
  lower_control_limit: 1,
  upper_spec_limit: 12,
  lower_spec_limit: 0,
};

function mockAddMeasurement(alertInsertResult: { error: { message: string } | null }) {
  const alertInsert = vi.fn().mockResolvedValue(alertInsertResult);
  (supabase.from as unknown as Mock).mockImplementation((table: string) => {
    if (table === 'spc_control_parameters') {
      return {
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: paramForaDeControle, error: null }) }),
        }),
      };
    }
    if (table === 'spc_measurements') {
      return {
        select: () => ({ eq: () => Promise.resolve({ count: 4, error: null }) }),
        insert: () => Promise.resolve({ error: null }),
      };
    }
    if (table === 'spc_alerts') {
      return { insert: alertInsert };
    }
    throw new Error(`tabela inesperada: ${table}`);
  });
  return alertInsert;
}

describe('useSPCMutations.addMeasurement — alerta de ponto fora de controle', () => {
  beforeEach(() => vi.clearAllMocks());

  const payload = { parameter_id: 'param-1', values: [20, 20, 20] };

  it('avisa na tela quando o alerta de ponto fora de controle nao pode ser gravado', async () => {
    const alertInsert = mockAddMeasurement({ error: { message: 'permissão negada' } });

    const { result } = renderHook(() => useSPCMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.addMeasurement.mutateAsync(payload);
    });

    expect(alertInsert).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    const mensagem = (toast.error as unknown as Mock).mock.calls[0]?.[0] as string;
    expect(mensagem).toContain('NÃO foi aberto');
    expect(mensagem).toContain('permissão negada');
  });

  it('avisa fora de controle quando o alerta e gravado', async () => {
    mockAddMeasurement({ error: null });

    const { result } = renderHook(() => useSPCMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.addMeasurement.mutateAsync(payload);
    });

    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith('Medição registrada: ponto fora de controle, alerta aberto.');
  });
});

describe('useSPCMutations.acknowledgeAlert', () => {
  beforeEach(() => vi.clearAllMocks());

  function mockAcknowledge(updated: { id: string } | null) {
    const maybeSingle = vi.fn().mockResolvedValue({ data: updated, error: null });
    const update = vi.fn(() => ({ eq: () => ({ select: () => ({ maybeSingle }) }) }));
    (supabase.from as unknown as Mock).mockReturnValue({ update });
    (supabase.auth.getUser as unknown as Mock).mockResolvedValue({
      data: { user: { id: 'user-coordenador' } },
      error: null,
    });
    return update;
  }

  it('falha com erro explicito quando a policy nao deixa gravar (0 linhas)', async () => {
    mockAcknowledge(null);

    const { result } = renderHook(() => useSPCMutations(), { wrapper: createWrapper() });

    act(() => {
      result.current.acknowledgeAlert.mutate({ id: 'alerta-1' });
    });

    await waitFor(() => expect(result.current.acknowledgeAlert.isError).toBe(true));
    expect(result.current.acknowledgeAlert.error?.message).toContain('Nenhum alerta foi reconhecido');
    expect(toast.success).not.toHaveBeenCalledWith('Alerta reconhecido');
  });

  it('grava acknowledged_by com o usuario da sessao', async () => {
    const update = mockAcknowledge({ id: 'alerta-1' });

    const { result } = renderHook(() => useSPCMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.acknowledgeAlert.mutateAsync({ id: 'alerta-1' });
    });

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ is_acknowledged: true, acknowledged_by: 'user-coordenador' })
    );
    expect(toast.success).toHaveBeenCalledWith('Alerta reconhecido');
  });
});

describe('useSPCAlerts', () => {
  beforeEach(() => vi.clearAllMocks());

  it('a fila ativa filtra alerta nao reconhecido, nao resolved_at', async () => {
    const limit = vi.fn().mockResolvedValue({ data: [], error: null });
    const eq = vi.fn(() => ({ limit }));
    const is = vi.fn(() => ({ limit }));
    (supabase.from as unknown as Mock).mockReturnValue({
      select: () => ({ order: () => ({ eq, is, limit }) }),
    });

    const { result } = renderHook(() => useSPCAlerts(true), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(eq).toHaveBeenCalledWith('is_acknowledged', false);
    expect(is).not.toHaveBeenCalled();
  });
});
