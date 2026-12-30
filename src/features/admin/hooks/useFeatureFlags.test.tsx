import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useFeatureFlags } from './useFeatureFlags';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => Promise.resolve({
        data: [{ id: '1', name: 'spcDashboard', description: null, is_enabled: true, rules: null }],
        error: null,
      }),
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      insert: () => Promise.resolve({ error: null }),
    }),
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function Sonda() {
  const { isEnabled } = useFeatureFlags();
  return <span data-testid="spc">{String(isEnabled('spcDashboard'))}</span>;
}

describe('useFeatureFlags — cache separado do FeatureFlagsContext', () => {
  // Regressao de producao: o FeatureFlagsContext (montado no layout) grava
  // Record<string, boolean> na chave ['feature-flags']; este hook grava
  // { raw, map } na MESMA chave. Quem lia depois recebia o shape do outro e
  // `flags.map.get` explodia com "Cannot read properties of undefined
  // (reading 'get')" — derrubando o ProtectedRoute em toda rota.
  it('não explodindo quando o cache já tem o shape do contexto', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(['feature-flags'], { spcDashboard: false });

    render(
      <QueryClientProvider client={qc}>
        <Sonda />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('spc').textContent).toBe('true'));
  });
});
