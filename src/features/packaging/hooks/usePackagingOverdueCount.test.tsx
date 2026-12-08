import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const settings = {
  id: '', package_types: [], defect_reasons: [], weight_unit: 'kg',
  sla_triage_hours: 4, sla_packaging_hours: 8, sla_total_hours: 24, warning_threshold_pct: 75,
};

vi.mock('./usePackagingSettings', async () => {
  const actual = await vi.importActual<typeof import('./usePackagingSettings')>('./usePackagingSettings');
  return { ...actual, usePackagingSettings: () => ({ data: settings }) };
});
vi.mock('./usePackagingSlaOverrides', () => ({ usePackagingSlaOverrides: () => ({ data: [] }) }));

const inMock = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: (...args: unknown[]) => inMock(...args),
      }),
    }),
  },
}));

import { usePackagingOverdueCount } from './usePackagingOverdueCount';

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const horasAtras = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

describe('usePackagingOverdueCount (A.8.55)', () => {
  // Sem fake timers: waitFor do React Query nao avanca com setSystemTime e o teste trava.
  beforeEach(() => { inMock.mockReset(); });

  it('erro de leitura nao vira zero vencidas — o hook expoe a falha', async () => {
    inMock.mockResolvedValue({ data: null, error: { message: 'permission denied' } });

    const { result } = renderHook(() => usePackagingOverdueCount(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it('conta apenas as tarefas com SLA vencido', async () => {
    inMock.mockResolvedValue({
      data: [
        { status: 'pending', created_at: horasAtras(9), started_at: null, completed_at: null, jobs: null },
        { status: 'pending', created_at: horasAtras(1), started_at: null, completed_at: null, jobs: null },
      ],
      error: null,
    });

    const { result } = renderHook(() => usePackagingOverdueCount(), { wrapper });

    await waitFor(() => expect(result.current.data).toBe(1));
  });
});
