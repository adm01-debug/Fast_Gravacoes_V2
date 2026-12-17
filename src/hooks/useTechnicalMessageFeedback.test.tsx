import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const upsert = vi.fn();
const select = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: (...args: unknown[]) => select(...args),
      upsert: (...args: unknown[]) => upsert(...args),
    })),
  },
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

import { useTechnicalMessageFeedback } from './useTechnicalMessageFeedback';

const wrapper = ({ children }: { children: ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

describe('useTechnicalMessageFeedback - voto por mensagem (A.11.18)', () => {
  beforeEach(() => {
    upsert.mockReset().mockResolvedValue({ error: null });
    select.mockReset().mockReturnValue({
      eq: () => ({ eq: () => Promise.resolve({ data: [{ message_id: 'm2', rating: 'down' }], error: null }) }),
    });
  });

  it('grava o voto do operador na mensagem', async () => {
    const { result } = renderHook(() => useTechnicalMessageFeedback('c1'), { wrapper });
    await waitFor(() => expect(select).toHaveBeenCalled());

    await act(async () => {
      await result.current.votar.mutateAsync({ messageId: 'm2', rating: 'down' });
    });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ message_id: 'm2', user_id: 'user-1', rating: 'down' }),
      { onConflict: 'message_id,user_id' },
    );
  });

  it('devolve o voto ja salvo para a mensagem', async () => {
    const { result } = renderHook(() => useTechnicalMessageFeedback('c1'), { wrapper });
    await waitFor(() => expect(result.current.votos.get('m2')).toBe('down'));
  });
});
