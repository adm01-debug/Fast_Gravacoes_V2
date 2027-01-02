import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { toast } from 'sonner';

const rpc = vi.fn();
const update = vi.fn();

vi.mock('@/components/ui/celebration', () => ({
  useCelebration: () => ({ celebrate: vi.fn(), triggerConfetti: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'coord-1' }, isAuthenticated: false, isManager: false, isCoordinator: false }),
}));
vi.mock('@/integrations/supabase/client', () => {
  const builder: any = {
    select: () => builder,
    eq: () => builder,
    neq: () => builder,
    in: () => builder,
    gte: () => builder,
    lte: () => builder,
    order: () => builder,
    limit: () => builder,
    range: () => builder,
    update: (...args: unknown[]) => {
      update(...args);
      return builder;
    },
    then: (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve),
  };
  return {
    supabase: {
      from: () => builder,
      rpc: (...args: unknown[]) => rpc(...args),
      channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    },
  };
});

import { useGamification } from './useGamification';

const montar = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: React.PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useGamification(), { wrapper });
};

describe('useGamification — decisão de resgate (E523)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpc.mockResolvedValue({ data: null, error: null });
  });

  it.each(['approved', 'cancelled'] as const)('%s passa por decidir_resgate, sem gravar na tabela', async (status) => {
    const { result } = montar();

    await act(() => result.current.reviewRedemption.mutateAsync({ id: 'resgate-1', status }));

    expect(rpc).toHaveBeenCalledWith('decidir_resgate', { p_id: 'resgate-1', p_status: status });
    expect(update).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('mostra o motivo escrito pelo banco quando a decisão é recusada', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Este resgate ja foi decidido.' } });
    const { result } = montar();

    await act(async () => {
      await result.current.reviewRedemption.mutateAsync({ id: 'resgate-1', status: 'approved' }).catch(() => {});
    });

    expect(toast.error).toHaveBeenCalledWith('Este resgate ja foi decidido.');
    expect(toast.success).not.toHaveBeenCalled();
  });
});
