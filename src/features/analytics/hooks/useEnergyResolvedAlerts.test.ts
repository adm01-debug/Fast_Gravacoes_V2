import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useEnergy } from './useEnergy';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    auth: { getSession: vi.fn() },
  },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({ getConfig: (_k: string, d?: unknown) => d, updateConfig: vi.fn(), isUpdating: false }),
}));

const resolvedAlert = {
  id: 'a9', machine_id: 'm1', alert_type: 'consumption', threshold_value: 10,
  current_value: 30, severity: 'critical', message: 'Pico de consumo noturno',
  is_resolved: true, resolved_at: '2026-12-02T08:30:00Z', resolved_by: 'user-42',
  created_at: '2026-12-01T10:00:00Z', machine: { name: 'Maquina 1' },
};

// profiles = null simula RLS negando a leitura do nome (o historico nao pode cair por isso)
function setup(profiles: { id: string; full_name: string | null }[] | null) {
  vi.mocked(supabase.from).mockImplementation((tbl: string) => {
    const b: Record<string, unknown> = {};
    let isResolvedFilter: unknown;
    Object.assign(b, {
      select() { return b; },
      gte() { return b; },
      lte() { return b; },
      in() { return b; },
      eq(column: string, value: unknown) {
        if (column === 'is_resolved') isResolvedFilter = value;
        return b;
      },
      order() { return b; },
      limit() { return b; },
      async then(resolve: (v: unknown) => void) {
        if (tbl === 'profiles') {
          resolve({ data: profiles, error: null });
          return;
        }
        if (tbl === 'energy_alerts') {
          resolve({ data: isResolvedFilter === true ? [resolvedAlert] : [], error: null });
          return;
        }
        resolve({ data: [], error: null });
      },
    });
    return b;
  });
}

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

describe('useEnergy.resolvedAlerts (quem resolveu)', () => {
  it('junta o nome do responsavel ao alerta resolvido', async () => {
    setup([{ id: 'user-42', full_name: 'Ana Souza' }]);
    const { result } = renderHook(() => useEnergy(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.resolvedAlerts).toHaveLength(1));
    expect(result.current.resolvedAlerts[0].resolved_by_name).toBe('Ana Souza');
    expect(result.current.resolvedAlerts[0].resolved_at).toBe('2026-12-02T08:30:00Z');
  });

  it('sem acesso ao nome mantem o historico com responsavel nulo', async () => {
    setup(null);
    const { result } = renderHook(() => useEnergy(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.resolvedAlerts).toHaveLength(1));
    expect(result.current.resolvedAlerts[0].resolved_by_name).toBeNull();
    expect(result.current.hasResolvedAlertsError).toBe(false);
  });
});
