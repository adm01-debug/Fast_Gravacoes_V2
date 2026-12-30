import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const { resposta, upsert } = vi.hoisted(() => ({
  resposta: { atual: Promise.resolve({ data: null, error: null }) as Promise<unknown> },
  upsert: vi.fn(() => Promise.resolve({ error: null })),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/auth', () => {
  const user = { id: 'u1' };
  return { useAuth: () => ({ user }) };
});
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => resposta.atual }) }),
      upsert,
    }),
  },
}));

import { useDashboardLayout } from './useDashboardLayout';

const Wrapper = ({ children }: { children: React.ReactNode }) => {
  const [client] = React.useState(() => new QueryClient());
  return React.createElement(QueryClientProvider, { client }, children);
};

const escondido = [{ id: 'trends', title: 'T', section: 'main', visible: false, order: 1 }];
const visivel = (widgets: { id: string; visible: boolean }[], id: string) =>
  widgets.find(w => w.id === id)?.visible;

describe('useDashboardLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    resposta.atual = Promise.resolve({ data: null, error: null });
  });

  it('usa o layout salvo no banco', async () => {
    resposta.atual = Promise.resolve({ data: { layout: escondido }, error: null });
    const { result } = renderHook(() => useDashboardLayout(), { wrapper: Wrapper });
    await waitFor(() => expect(visivel(result.current.widgets, 'trends')).toBe(false));
    expect(result.current.widgets).toHaveLength(10);
  });

  it('cai no localStorage quando o banco não tem linha', async () => {
    localStorage.setItem('dashboard-layout-u1', JSON.stringify(escondido));
    const { result } = renderHook(() => useDashboardLayout(), { wrapper: Wrapper });
    await waitFor(() => expect(visivel(result.current.widgets, 'trends')).toBe(false));
  });

  it('o que a pessoa alterou não é sobrescrito pela leitura que chega depois', async () => {
    let entregar: (v: unknown) => void = () => {};
    resposta.atual = new Promise(resolve => { entregar = resolve; });
    const { result } = renderHook(() => useDashboardLayout(), { wrapper: Wrapper });

    await act(async () => { result.current.toggleWidgetVisibility('occupancy'); });
    await act(async () => { entregar({ data: { layout: escondido }, error: null }); });

    expect(visivel(result.current.widgets, 'occupancy')).toBe(false);
    expect(visivel(result.current.widgets, 'trends')).toBe(true);
    expect(upsert).toHaveBeenCalledTimes(1);
  });
});
