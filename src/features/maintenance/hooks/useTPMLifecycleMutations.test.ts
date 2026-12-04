import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));

const chamadas: Array<{ tabela: string; patch?: Record<string, unknown>; filtros: Array<[string, string, unknown]> }> = [];
let linhaDevolvida: { id: string } | null = { id: 'sched-1' };

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      update: (patch: Record<string, unknown>) => {
        const registro = { tabela, patch, filtros: [] as Array<[string, string, unknown]> };
        chamadas.push(registro);
        const cadeia: Record<string, unknown> = {
          eq: (coluna: string, valor: unknown) => {
            registro.filtros.push(['eq', coluna, valor]);
            return cadeia;
          },
          neq: (coluna: string, valor: unknown) => {
            registro.filtros.push(['neq', coluna, valor]);
            return cadeia;
          },
          select: () => ({ maybeSingle: () => Promise.resolve({ data: linhaDevolvida, error: null }) }),
          then: (resolve: (v: { error: null }) => void) => resolve({ error: null }),
        };
        return cadeia;
      },
      insert: () => Promise.resolve({ error: null }),
    }),
    rpc: () => Promise.resolve({ data: null, error: null }),
  },
}));

import { useTPMLifecycleMutations } from './useTPMLifecycleMutations';

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

const render = () =>
  renderHook(() => useTPMLifecycleMutations({ schedules: [], alerts: [] }), { wrapper: wrapper() });

const agendamento = (next_due_at: string) => ({
  id: 'sched-1',
  machine_id: 'm1',
  maintenance_type_id: 'preventiva',
  name: 'Troca de óleo',
  interval_days: 30,
  next_due_at,
  estimated_duration_minutes: 60,
});

describe('updateSchedule (etapa 282)', () => {
  beforeEach(() => {
    chamadas.length = 0;
    linhaDevolvida = { id: 'sched-1' };
  });

  it('reagendar para o futuro encerra os alertas pendentes, menos o preditivo', async () => {
    const { result } = render();
    const amanha = new Date(Date.now() + 86_400_000).toISOString();

    await result.current.updateSchedule.mutateAsync(agendamento(amanha));
    await waitFor(() => expect(result.current.updateSchedule.isSuccess).toBe(true));

    const agendamentos = chamadas.filter((c) => c.tabela === 'maintenance_schedules');
    const alertas = chamadas.filter((c) => c.tabela === 'maintenance_alerts');
    expect(agendamentos).toHaveLength(1);
    expect(agendamentos[0].patch).not.toHaveProperty('id');
    expect(alertas).toHaveLength(1);
    expect(alertas[0].patch?.is_resolved).toBe(true);
    expect(alertas[0].filtros).toEqual([
      ['eq', 'schedule_id', 'sched-1'],
      ['eq', 'is_resolved', false],
      ['neq', 'alert_type', 'predictive'],
    ]);
  });

  it('data no passado nao encerra alerta nenhum', async () => {
    const { result } = render();
    const ontem = new Date(Date.now() - 86_400_000).toISOString();

    await result.current.updateSchedule.mutateAsync(agendamento(ontem));
    await waitFor(() => expect(result.current.updateSchedule.isSuccess).toBe(true));

    expect(chamadas.filter((c) => c.tabela === 'maintenance_alerts')).toHaveLength(0);
  });

  it('falha quando a policy esconde a linha (sem erro e sem linha)', async () => {
    linhaDevolvida = null;
    const { result } = render();

    await expect(
      result.current.updateSchedule.mutateAsync(agendamento(new Date(Date.now() + 86_400_000).toISOString())),
    ).rejects.toThrow(/Nenhum agendamento foi alterado/);
    expect(chamadas.filter((c) => c.tabela === 'maintenance_alerts')).toHaveLength(0);
  });
});

describe('deactivateSchedule (etapa 283)', () => {
  beforeEach(() => {
    chamadas.length = 0;
    linhaDevolvida = { id: 'sched-1' };
  });

  it('marca is_active = false e encerra todos os alertas pendentes do agendamento', async () => {
    const { result } = render();

    await result.current.deactivateSchedule.mutateAsync('sched-1');
    await waitFor(() => expect(result.current.deactivateSchedule.isSuccess).toBe(true));

    const agendamentos = chamadas.filter((c) => c.tabela === 'maintenance_schedules');
    const alertas = chamadas.filter((c) => c.tabela === 'maintenance_alerts');
    expect(agendamentos[0].patch).toEqual({ is_active: false });
    // Nao e DELETE: o historico de execucoes aponta para o agendamento.
    expect(chamadas.every((c) => c.patch !== undefined)).toBe(true);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].filtros).toEqual([
      ['eq', 'schedule_id', 'sched-1'],
      ['eq', 'is_resolved', false],
    ]);
  });

  it('falha quando a policy esconde a linha', async () => {
    linhaDevolvida = null;
    const { result } = render();

    await expect(result.current.deactivateSchedule.mutateAsync('sched-1')).rejects.toThrow(
      /Nenhum agendamento foi desativado/,
    );
  });
});
