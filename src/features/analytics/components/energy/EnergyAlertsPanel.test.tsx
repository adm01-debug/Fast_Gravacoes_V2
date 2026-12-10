import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { AIEnergyAdvisor } from './AIEnergyAdvisor';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), auth: { getSession: vi.fn() } },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({ getConfig: (_k: string, d?: unknown) => d, updateConfig: vi.fn(), isUpdating: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const alert = {
  id: 'a1', machine_id: 'm1', alert_type: 'consumption', threshold_value: 10,
  current_value: 20, severity: 'critical', message: 'Consumo acima do limite',
  is_resolved: false, resolved_at: null, resolved_by: null,
  created_at: '2026-12-01T10:00:00Z', machine: { name: 'Maquina 1' },
};

const resolvedAlert = {
  ...alert, id: 'a2', message: 'Pico de consumo noturno',
  is_resolved: true, resolved_at: '2026-12-02T08:30:00Z', resolved_by: 'user-42',
};

const captured: { payload: Record<string, unknown> | null } = { payload: null };

beforeEach(() => {
  captured.payload = null;
  vi.mocked(supabase.auth.getSession).mockResolvedValue({
    data: { session: { user: { id: 'user-42' } } }, error: null,
  } as never);
  vi.mocked(supabase.from).mockImplementation((tbl: string) => {
    const b: Record<string, unknown> = {};
    let isResolvedFilter: unknown;
    Object.assign(b, {
      select() { return b; },
      gte() { return b; }, lte() { return b; }, in() { return b; },
      eq(column: string, value: unknown) {
        if (column === 'is_resolved') isResolvedFilter = value;
        return b;
      },
      order() { return b; }, limit() { return b; },
      update(payload: Record<string, unknown>) {
        if (tbl === 'energy_alerts') captured.payload = payload;
        return b;
      },
      maybeSingle: async () => ({ data: { id: 'a1' }, error: null }),
      async then(resolve: (v: unknown) => void) {
        if (tbl === 'profiles') {
          resolve({ data: [{ id: 'user-42', full_name: 'Ana Souza' }], error: null });
          return;
        }
        if (tbl === 'energy_alerts') {
          resolve({ data: isResolvedFilter === true ? [resolvedAlert] : [alert], error: null });
          return;
        }
        resolve({ data: [], error: null });
      },
    });
    return b;
  });
});

function renderAdvisor() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    React.createElement(QueryClientProvider, { client }, React.createElement(AIEnergyAdvisor)),
  );
}

describe('EnergyAlertsPanel montado na tela de energia', () => {
  it('o advisor renderizado pela rota /energy monta o painel de alertas', async () => {
    renderAdvisor();
    expect(await screen.findByText('Consumo acima do limite')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Resolver/i })).toBeTruthy();
  });

  it('clicar em Resolver grava resolved_by do usuario da sessao', async () => {
    renderAdvisor();
    fireEvent.click(await screen.findByRole('button', { name: /Resolver/i }));
    await waitFor(() => expect(captured.payload).not.toBeNull());
    expect(captured.payload).toMatchObject({ is_resolved: true, resolved_by: 'user-42' });
  });

  it('mostra na tela quem resolveu o alerta', async () => {
    renderAdvisor();
    expect(await screen.findByText(/Resolvido por Ana Souza/)).toBeTruthy();
  });
});
