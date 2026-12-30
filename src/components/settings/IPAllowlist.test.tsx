import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { insert, erro } = vi.hoisted(() => ({ insert: vi.fn(), erro: vi.fn() }));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: null, isCoordinator: true }) }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: erro }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
      insert,
    }),
  },
}));

import { IPAllowlist } from './IPAllowlist';

describe('IPAllowlist — autoria', () => {
  it('não insere IP sem usuário na sessão', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <IPAllowlist />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /adicionar ip/i }));
    fireEvent.change(screen.getByLabelText('Endereço IP'), { target: { value: '10.0.0.1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(erro).toHaveBeenCalled());
    expect((erro.mock.calls[0][0] as Error).message).toMatch(/Sessão expirada/);
    expect(insert).not.toHaveBeenCalled();
  });
});
