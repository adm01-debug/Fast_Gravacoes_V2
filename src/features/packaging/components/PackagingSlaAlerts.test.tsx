import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const estado = vi.hoisted(() => ({
  nivelServidor: 'overdue' as string | null,
}));

vi.mock('../hooks/usePackagingSettings', async (orig) => ({
  ...(await orig<typeof import('../hooks/usePackagingSettings')>()),
  usePackagingSettings: () => ({
    data: {
      id: 's', package_types: [], defect_reasons: [], weight_unit: 'kg',
      sla_triage_hours: 4, sla_packaging_hours: 8, sla_total_hours: 24, warning_threshold_pct: 75,
    },
  }),
}));
vi.mock('../hooks/usePackagingSlaOverrides', () => ({
  usePackagingSlaOverrides: () => ({ data: [] }),
  resolveEffectiveSlaSettings: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: vi.fn(async () =>
      estado.nivelServidor
        ? { data: [{ elapsed_hours: 1, sla_hours: 4, progress_pct: 25, level: estado.nivelServidor }], error: null }
        : { data: null, error: { message: 'falhou' } },
    ),
  },
}));

import { PackagingSlaAlerts } from './PackagingSlaAlerts';
import { supabase } from '@/integrations/supabase/client';

const atrasada = {
  id: 't1',
  status: 'pending',
  created_at: new Date(Date.now() - 10 * 3600_000).toISOString(), // 10h > SLA de 4h
  started_at: null,
  completed_at: null,
  jobs: { order_number: 'OS-77', technique_id: null, client: null },
} as never;

function renderizar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PackagingSlaAlerts tasks={[atrasada]} onOpen={() => {}} />
    </QueryClientProvider>,
  );
}

describe('PackagingSlaAlerts — confirmação pela RPC packaging_task_sla_status', () => {
  beforeEach(() => {
    estado.nivelServidor = 'overdue';
    vi.mocked(supabase.rpc).mockClear();
  });

  it('manda ao banco as horas de SLA da etapa e mantém o alerta quando o servidor confirma', async () => {
    renderizar();
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalled());
    const [nome, args] = vi.mocked(supabase.rpc).mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(nome).toBe('packaging_task_sla_status');
    expect(args).toMatchObject({ _status: 'pending', _sla_triage: 4, _warn_pct: 75 });
    expect(await screen.findByText(/1 atrasada/)).toBeInTheDocument();
  });

  it('tira o alerta quando o servidor diz que a tarefa está no prazo (relógio local errado)', async () => {
    estado.nivelServidor = 'ok';
    renderizar();
    await waitFor(() => expect(screen.queryByText(/atrasada/)).toBeNull());
    expect(screen.queryByText(/OS-77/)).toBeNull();
  });

  it('se a RPC falha, vale o cálculo local', async () => {
    estado.nivelServidor = null;
    renderizar();
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalled());
    expect(await screen.findByText(/1 atrasada/)).toBeInTheDocument();
  });
});
