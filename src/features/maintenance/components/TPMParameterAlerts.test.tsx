import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

describe('TPMParameterAlerts', () => {
  beforeEach(() => {
    state.read = { data: [alertRow], error: null };
    state.readNeverResolves = false;
    state.update = { data: null, error: null };
    state.toastSuccess.mockClear();
    state.toastError.mockClear();
  });

  it('recusa o "ciente" quando o update nao afeta nenhuma linha', async () => {
    // RLS de UPDATE e restrita a admin/coordenador: o update volta 204 sem
    // linha e o desvio continua aberto — a tela nao pode confirmar.
    render(<TPMParameterAlerts />);

    fireEvent.click(await screen.findByRole('button', { name: /Marcar como ciente/i }));

    await waitFor(() => {
      expect(state.toastError).toHaveBeenCalledWith(
        'Desvio não foi marcado: sem permissão para resolver este alerta',
      );
    });
    expect(state.toastSuccess).not.toHaveBeenCalled();
    expect(screen.getByText('Pressão')).toBeInTheDocument();
  });

  it('confirma o "ciente" quando o update devolve a linha afetada', async () => {
    state.update = { data: { id: 'alert-1' }, error: null };
    render(<TPMParameterAlerts />);

    fireEvent.click(await screen.findByRole('button', { name: /Marcar como ciente/i }));

    await waitFor(() => {
      expect(state.toastSuccess).toHaveBeenCalledWith('Alerta resolvido');
    });
    expect(state.toastError).not.toHaveBeenCalled();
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
