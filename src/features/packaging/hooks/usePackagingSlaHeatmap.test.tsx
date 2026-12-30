import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { usePackagingSlaHeatmap } from './usePackagingSlaHeatmap';
import type { PackagingSettings } from './usePackagingSettings';
import type { PackagingSlaOverride } from './usePackagingSlaOverrides';

const { banco } = vi.hoisted(() => ({
  banco: { resposta: { data: [] as unknown, error: null as unknown }, leituras: 0 },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        gte: () => {
          banco.leituras += 1;
          return Promise.resolve(banco.resposta);
        },
      }),
    }),
  },
}));

const CONFIG: PackagingSettings = {
  id: 'cfg',
  package_types: [],
  defect_reasons: [],
  weight_unit: 'kg',
  sla_triage_hours: 4,
  sla_packaging_hours: 8,
  sla_total_hours: 10,
  warning_threshold_pct: 80,
};

// Horários locais, como o mapa (getDay/getHours). 2026-03-09 é uma segunda-feira.
const tarefa = (created_at: string, over: Record<string, unknown> = {}) => ({
  id: created_at,
  status: 'packaging',
  created_at,
  started_at: null,
  completed_at: null,
  jobs: { technique_id: 't1', client: 'ACME' },
  ...over,
});

function renderizar(config: PackagingSettings | undefined, overrides?: PackagingSlaOverride[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => usePackagingSlaHeatmap(config, 30, overrides), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

describe('usePackagingSlaHeatmap', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-09T18:00:00'));
    banco.resposta = { data: [], error: null };
    banco.leituras = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('não consulta sem a configuração de SLA', () => {
    renderizar(undefined);
    expect(banco.leituras).toBe(0);
  });

  it('distribui por dia e hora de criação e aponta o pico de atrasos', async () => {
    banco.resposta = {
      data: [
        tarefa('2026-03-09T06:10:00'), // 12h de 8h de embalagem: atrasada
        tarefa('2026-03-09T06:40:00'), // atrasada
        tarefa('2026-03-09T11:00:00'), // 7h de 8h: atenção
        tarefa('2026-03-09T17:00:00'), // 1h: no prazo
      ],
      error: null,
    };

    const { result } = renderizar(CONFIG);
    await waitFor(() => expect(result.current.data).toBeDefined());

    const celula = (hora: number) => result.current.data?.cells.find((c) => c.weekday === 1 && c.hour === hora);
    expect(result.current.data?.cells).toHaveLength(168);
    expect(celula(6)).toMatchObject({ total: 2, overdue: 2, breachRate: 1 });
    expect(celula(11)).toMatchObject({ total: 1, overdue: 0, warning: 1, breachRate: 0 });
    expect(celula(17)).toMatchObject({ total: 1, overdue: 0, warning: 0 });
    expect(result.current.data).toMatchObject({
      totalTasks: 4,
      totalOverdue: 2,
      maxOverdue: 2,
      peakLabel: 'Seg · 06h (2)',
    });
  });

  it('respeita o prazo específico do cliente ao marcar atraso', async () => {
    banco.resposta = { data: [tarefa('2026-03-09T06:10:00')], error: null };
    const doCliente = {
      id: 'o1',
      technique_id: null,
      client: 'ACME',
      sla_triage_hours: 24,
      sla_packaging_hours: 24,
      sla_total_hours: 48,
      warning_threshold_pct: 80,
      is_active: true,
    } as PackagingSlaOverride;

    const { result } = renderizar(CONFIG, [doCliente]);
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data).toMatchObject({ totalOverdue: 0, peakLabel: null });
  });

  it('expõe o erro da leitura', async () => {
    banco.resposta = { data: null, error: { message: 'negado' } };
    const { result } = renderizar(CONFIG);
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
