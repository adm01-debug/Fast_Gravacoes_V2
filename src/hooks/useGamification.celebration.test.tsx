import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const celebrate = vi.fn();
const triggerConfetti = vi.fn();
vi.mock('@/components/ui/celebration', () => ({
  useCelebration: () => ({ celebrate, triggerConfetti }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'op-1' }, isAuthenticated: true, isManager: false, isCoordinator: false }),
}));

let conquistas: any[] = [];
vi.mock('@/integrations/supabase/client', () => {
  const resposta = (tabela: string, o = 0, l = 1000) =>
    Promise.resolve({
      data: tabela === 'operator_achievements' ? conquistas.slice(o, o + l + 1) : [],
      error: null,
    });
  const builder = (tabela: string): any => {
    const b: any = {
      select: () => b,
      eq: () => b,
      in: () => b,
      gte: () => b,
      lte: () => b,
      order: () => b,
      limit: () => b,
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      range: (o: number, l: number) => resposta(tabela, o, l),
      then: (resolve: any) => resposta(tabela).then(resolve),
    };
    return b;
  };
  return {
    supabase: {
      from: (tabela: string) => builder(tabela),
      rpc: () => Promise.resolve({ data: null, error: null }),
      channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    },
  };
});

import { useGamification } from './useGamification';

describe('useGamification — conquista nova é comemorada (A.8.18/A.8.27/A.8.57)', () => {
  beforeEach(() => {
    celebrate.mockReset();
    triggerConfetti.mockReset();
    conquistas = [conquista('a1', 'Primeira gravação')];
  });

  const conquista = (id: string, nome: string) => ({
    id,
    operator_id: 'op-1',
    achievement_type: 'speed',
    achievement_name: nome,
    description: null,
    icon: 'trophy',
    points: 10,
    achieved_at: '2026-12-06T10:00:00Z',
  });

  it('não comemora a carga inicial, só o que chega depois', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const wrapper = ({ children }: React.PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    renderHook(() => useGamification('weekly'), { wrapper });

    await waitFor(() => expect(client.getQueryData(['operator-achievements'])).toBeTruthy());
    expect(celebrate).not.toHaveBeenCalled();
    expect(triggerConfetti).not.toHaveBeenCalled();

    conquistas = [conquista('a1', 'Primeira gravação'), conquista('a2', 'Dez gravações')];
    await client.refetchQueries({ queryKey: ['operator-achievements'] });

    await waitFor(() => expect(celebrate).toHaveBeenCalledTimes(1));
    expect(triggerConfetti).toHaveBeenCalledTimes(1);
    expect(celebrate).toHaveBeenCalledWith(
      expect.objectContaining({ icon: 'trophy', message: expect.stringContaining('Dez gravações') })
    );
  });
});