import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TPMParameterAlerts } from './TPMParameterAlerts';

const alertRow = {
  id: 'alert-1',
  parameter_name: 'Pressão',
  recorded_value: '120',
  recommended_range: '80-100',
  created_at: '2026-11-26T12:00:00.000Z',
  execution: { machine: { name: 'Maquina A', code: 'M-01' } },
};

const state = vi.hoisted(() => ({
  read: { data: [] as unknown[] | null, error: null as unknown },
  readNeverResolves: false,
  update: { data: null as unknown, error: null as unknown },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () =>
            state.readNeverResolves ? new Promise<never>(() => {}) : state.read,
        }),
      }),
      update: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: async () => state.update,
          }),
        }),
      }),
    }),
  },
}));

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: () => undefined,
}));

vi.mock('@/lib/logger', () => ({
  logger: { warn: () => undefined },
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => state.toastSuccess(...args),
    error: (...args: unknown[]) => state.toastError(...args),
  },
}));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ isCoordinator: true }) }));

// Cobertura preservada da PR #523: a #561 reescreveu TPMParameterAlerts.test.tsx
// para a baixa com motivo/evidencia e nao cobre a falha de LEITURA, que segue
// valendo na tela (estado loadError). Estes tres casos vieram de la sem mudanca.
describe('TPMParameterAlerts — falha de carga (cobertura da #523)', () => {
  beforeEach(() => {
    state.read = { data: [alertRow], error: null };
    state.readNeverResolves = false;
    state.update = { data: null, error: null };
    state.toastSuccess.mockClear();
    state.toastError.mockClear();
  });

  it('mostra aviso de falha de carga em vez de painel vazio', async () => {
    state.read = { data: null, error: { message: 'permission denied' } };
    render(<TPMParameterAlerts />);

    expect(
      await screen.findByText('Não foi possível carregar os desvios de regulagem.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tentar novamente/i })).toBeInTheDocument();
  });

  it('mostra "carregando" ao tentar novamente, mesmo se a leitura falhar de novo', async () => {
    state.read = { data: null, error: { message: 'permission denied' } };
    render(<TPMParameterAlerts />);

    const retry = await screen.findByRole('button', { name: /Tentar novamente/i });
    state.readNeverResolves = true;
    fireEvent.click(retry);

    // Sem limpar o aviso no clique o painel ficaria identico e o usuario nao
    // saberia se o botao fez algo.
    expect(screen.getByText('Carregando desvios...')).toBeInTheDocument();
  });

  it('recarrega apos a falha quando a leitura volta a funcionar', async () => {
    state.read = { data: null, error: { message: 'permission denied' } };
    render(<TPMParameterAlerts />);

    const retry = await screen.findByRole('button', { name: /Tentar novamente/i });
    state.read = { data: [alertRow], error: null };
    fireEvent.click(retry);

    expect(await screen.findByText('Pressão')).toBeInTheDocument();
    expect(
      screen.queryByText('Não foi possível carregar os desvios de regulagem.'),
    ).not.toBeInTheDocument();
  });
});
