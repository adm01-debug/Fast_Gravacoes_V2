import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { format } from 'date-fns';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), auth: { getUser: vi.fn() } },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn(), createAppError: vi.fn() }));

const horasOperacao = { current: { start: '07:00', end: '18:00' }, loading: false };

vi.mock('@/features/admin', () => ({
  useBusinessConfig: () => ({
    getConfig: (chave: string, padrao: unknown) => (chave === 'operating_hours' ? horasOperacao.current : padrao),
    isLoading: horasOperacao.loading,
  }),
}));

const maquina = { id: 'maquina-1', code: 'M1', name: 'Maquina 1', technique_id: 'tecnica-1' };

vi.mock('@/features/jobs', () => ({
  useJobs: () => ({
    data: [{
      id: 'job-1',
      machine_id: 'maquina-1',
      technique_id: 'tecnica-1',
      status: 'ready',
      estimated_duration: 600,
      scheduled_date: format(new Date(), 'yyyy-MM-dd'),
      order_number: 'OS-1',
    }],
  }),
  useTechniques: () => ({ data: [{ id: 'tecnica-1', name: 'Tecnica' }] }),
}));

vi.mock('@/features/production', () => ({
  useMachines: () => ({ data: [maquina] }),
}));

import { useLoadBalancingWithActions } from './useLoadBalancingWithActions';

function render() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useLoadBalancingWithActions(), {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client }, children as React.ReactNode),
  });
}

// A.9.104: a capacidade do dia vem de business_config.operating_hours, nao 11h fixas.
describe('useLoadBalancingWithActions - capacidade do dia', () => {
  it('usa a jornada configurada em vez das 11 horas fixas', () => {
    horasOperacao.current = { start: '08:00', end: '14:00' }; // 6h = 360 min
    horasOperacao.loading = false;
    const { result } = render();
    const carga = result.current.byTechnique[0].machines[0];
    expect(carga.scheduledMinutes).toBe(600);
    // 660 min (11h fixas) deixariam 60 min livres; 360 min deixa zero.
    expect(carga.availableMinutes).toBe(0);
    expect(carga.occupancyRate).toBe(100);
  });

  it('aguarda a configuracao carregar antes de calcular', () => {
    horasOperacao.current = { start: '07:00', end: '18:00' };
    horasOperacao.loading = true;
    const { result } = render();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.byTechnique).toHaveLength(0);
  });
});