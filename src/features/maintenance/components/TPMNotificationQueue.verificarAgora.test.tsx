import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TPMNotificationQueue } from './TPMNotificationQueue';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: () => ({
      select: () => ({
        order: () => ({
          limit: async () => ({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));

function renderComponent() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TPMNotificationQueue />
    </QueryClientProvider>,
  );
}

describe('TPMNotificationQueue — Verificar prazos agora', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('chama check_tpm_schedules_notifications e avisa que a verificação foi disparada', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    renderComponent();
    await userEvent.click(await screen.findByRole('button', { name: /verificar prazos agora/i }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('check_tpm_schedules_notifications'));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
  });

  it('explica a falta de permissão (42501) em vez de mostrar erro técnico', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permissao_negada' } });
    renderComponent();
    await userEvent.click(await screen.findByRole('button', { name: /verificar prazos agora/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(expect.stringMatching(/coordenador, gerente ou admin/i)),
    );
  });
});
