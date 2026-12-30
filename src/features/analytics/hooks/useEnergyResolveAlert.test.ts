import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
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

// Guarda o payload do update em energy_alerts e quantas linhas o PostgREST devolveu
const captured: { payload: Record<string, unknown> | null } = { payload: null };

function setup(updateResult: { data: unknown; error: unknown }) {
  captured.payload = null;
  vi.mocked(supabase.from).mockImplementation((tbl: string) => {
    const b: Record<string, unknown> = {};
    Object.assign(b, {
      select() { return b; },
      gte() { return b; },
      lte() { return b; },
      eq() { return b; },
      order() { return b; },
      limit() { return b; },
      update(payload: Record<string, unknown>) {
        if (tbl === 'energy_alerts') captured.payload = payload;
        return b;
      },
      maybeSingle: async () => updateResult,
      async then(resolve: (v: unknown) => void) {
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

describe('useEnergy.resolveAlert (responsavel)', () => {
  beforeEach(() => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: { user: { id: 'user-42' } } },
      error: null,
    } as never);
  });

  it('grava resolved_by com o usuario da sessao', async () => {
    setup({ data: { id: 'a1' }, error: null });
    const { result } = renderHook(() => useEnergy(undefined, { enabled: false }), { wrapper: makeWrapper() });

    await result.current.resolveAlert.mutateAsync('a1');

    expect(captured.payload).toMatchObject({ is_resolved: true, resolved_by: 'user-42' });
    expect(captured.payload?.resolved_at).toBeTruthy();
  });

  it('update barrado pelo RLS (0 linhas) falha em vez de confirmar a resolucao', async () => {
    setup({ data: null, error: null });
    const { result } = renderHook(() => useEnergy(undefined, { enabled: false }), { wrapper: makeWrapper() });

    await expect(result.current.resolveAlert.mutateAsync('a1')).rejects.toThrow(/Nenhum alerta foi resolvido/);
  });

  it('sem sessao nao envia update anonimo', async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: null }, error: null } as never);
    setup({ data: { id: 'a1' }, error: null });
    const { result } = renderHook(() => useEnergy(undefined, { enabled: false }), { wrapper: makeWrapper() });

    await expect(result.current.resolveAlert.mutateAsync('a1')).rejects.toThrow(/Sessao expirada/);
    expect(captured.payload).toBeNull();
  });
});
