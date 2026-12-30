import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { toastErro, toastOk } = vi.hoisted(() => ({
  toastErro: vi.fn(),
  toastOk: vi.fn(),
}));

let updateFalha = false;
let updateSemLinha = false;
let updatePendente = false;

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => toastErro(...args),
    success: (...args: unknown[]) => toastOk(...args),
    warning: (...args: unknown[]) => toastErro(...args),
    info: (...args: unknown[]) => toastErro(...args),
  },
}));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));

const alerta = {
  id: 'alerta-1',
  user_id: 'user-1',
  device_id: null,
  ip_address: '10.0.0.1',
  user_agent: null,
  email_sent: false,
  email_sent_at: null,
  acknowledged: false,
  acknowledged_at: null,
  created_at: '2026-12-05T10:00:00Z',
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: () => Promise.resolve({ data: [alerta], error: null }),
          }),
        }),
      }),
      update: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: () =>
              updatePendente
                ? new Promise(() => undefined)
                : Promise.resolve(
                    updateFalha
                      ? { data: null, error: { message: 'Failed to fetch' } }
                      : { data: updateSemLinha ? null : { id: 'alerta-1' }, error: null },
                  ),
          }),
        }),
      }),
    }),
  },
}));

import { SecurityAlertsPanel } from './SecurityAlertsPanel';

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe('SecurityAlertsPanel — retorno ao marcar alerta como ciente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateFalha = false;
    updateSemLinha = false;
    updatePendente = false;
  });

  it('avisa o usuario quando o update falha (rede/5xx)', async () => {
    updateFalha = true;
    render(<SecurityAlertsPanel />, { wrapper });

    fireEvent.click(await screen.findByRole('button', { name: /reconhecer/i }));

    await waitFor(() =>
      expect(toastErro).toHaveBeenCalledWith('Erro ao marcar alerta como ciente', expect.anything()),
    );
    expect(toastOk).not.toHaveBeenCalled();
  });

  it('avisa quando nenhuma linha foi alterada (update barrado pela RLS: 204 sem linha)', async () => {
    updateSemLinha = true;
    render(<SecurityAlertsPanel />, { wrapper });

    fireEvent.click(await screen.findByRole('button', { name: /reconhecer/i }));

    await waitFor(() =>
      expect(toastErro).toHaveBeenCalledWith('Erro ao marcar alerta como ciente', expect.anything()),
    );
    expect(toastOk).not.toHaveBeenCalled();
  });

  it('confirma o sucesso quando a linha foi alterada', async () => {
    render(<SecurityAlertsPanel />, { wrapper });

    fireEvent.click(await screen.findByRole('button', { name: /reconhecer/i }));

    await waitFor(() => expect(toastOk).toHaveBeenCalledWith('Alerta marcado como ciente.'));
    expect(toastErro).not.toHaveBeenCalled();
  });

  it('desabilita o botao enquanto o update esta em andamento', async () => {
    updatePendente = true;
    render(<SecurityAlertsPanel />, { wrapper });

    const botao = await screen.findByRole('button', { name: /reconhecer/i });
    fireEvent.click(botao);

    await waitFor(() => expect((botao as HTMLButtonElement).disabled).toBe(true));
  });
});
