import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/errorHandling', () => ({
  showErrorToast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
}));

import { useABCMutations } from './useABCMutations';
import { supabase } from '@/integrations/supabase/client';
import type { ABCActivity, ABCActivityRate } from './types';
import type { Database } from '@/integrations/supabase/types';

type Job = Database['public']['Tables']['jobs']['Row'];
type Technique = Database['public']['Tables']['techniques']['Row'];

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

const PERIODO_ABERTO = { period_start: '2020-01-01', period_end: '2999-12-31' };

const atividade = (id: string, technique_id: string | null): ABCActivity => ({
  id,
  name: `Atividade ${id}`,
  description: null,
  cost_driver: 'quantity',
  technique_id,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
});

const taxa = (activity_id: string): ABCActivityRate => ({
  id: `taxa-${activity_id}`,
  activity_id,
  cost_pool_id: `pool-${activity_id}`,
  rate_per_unit: 10,
  ...PERIODO_ABERTO,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
});

const job = (technique_id: string | null): Job =>
  ({
    id: 'job-1',
    technique_id,
    actual_start_time: null,
    actual_end_time: null,
    estimated_duration: 60,
    produced_quantity: 3,
  } as unknown as Job);

const tecnica = (id: string) => ({ id } as unknown as Technique);

let linhasInseridas: { activity_id: string }[] = [];

let rpcMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  linhasInseridas = [];
  // AT.46: o custo do job e trocado por uma RPC transacional
  // (replace_abc_job_costs), nao mais por delete + insert separados.
  rpcMock = vi.fn((_fn: string, args: { p_costs: { activity_id: string }[] }) => {
    linhasInseridas = args.p_costs;
    return Promise.resolve({ error: null });
  });
  (supabase.rpc as unknown as ReturnType<typeof vi.fn>).mockImplementation(rpcMock);
});

async function calcular(techniques: Technique[], jobs: Job[]) {
  const { result } = renderHook(
    () =>
      useABCMutations({
        activities: [atividade('generica', null), atividade('laser', 'tecnica-laser'), atividade('bordado', 'tecnica-bordado')],
        activityRates: [taxa('generica'), taxa('laser'), taxa('bordado')],
        jobs,
        techniques,
      }),
    { wrapper: createWrapper() },
  );
  await result.current.calculateJobCost.mutateAsync('job-1');
}

describe('useABCMutations — custo ABC por tecnica', () => {
  it('atividade de tecnica especifica so entra no job daquela tecnica', async () => {
    await calcular([tecnica('tecnica-laser'), tecnica('tecnica-bordado')], [job('tecnica-laser')]);

    await waitFor(() => expect(linhasInseridas.length).toBe(2));
    expect(linhasInseridas.map((l) => l.activity_id).sort()).toEqual(['generica', 'laser']);
  });

  it('job sem tecnica conhecida recebe apenas a atividade generica', async () => {
    await calcular([tecnica('tecnica-laser')], [job(null)]);

    await waitFor(() => expect(linhasInseridas.length).toBe(1));
    expect(linhasInseridas[0].activity_id).toBe('generica');
  });

  it('grava por RPC transacional: nada de delete/insert solto (AT.46)', async () => {
    await calcular([tecnica('tecnica-laser')], [job('tecnica-laser')]);

    await waitFor(() => expect(rpcMock).toHaveBeenCalled());
    const [fn, args] = rpcMock.mock.calls[0];
    expect(fn).toBe('replace_abc_job_costs');
    expect(args.p_job_id).toBe('job-1');
    expect(supabase.from).not.toHaveBeenCalledWith('abc_job_costs');
  });
});