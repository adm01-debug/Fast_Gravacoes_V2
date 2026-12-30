import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WebhookLogsPanel } from './WebhookLogsPanel';
import { useWebhookLogs } from '@/features/admin/hooks/useWebhookLogs';

vi.mock('@/features/admin/hooks/useWebhookLogs', () => ({ useWebhookLogs: vi.fn() }));

const base = {
  logs: [],
  total: 0,
  fontes: [],
  pagina: 0,
  porPagina: 20,
  totalPaginas: 1,
  isLoading: false,
  error: null,
  podeLer: true,
  refetch: vi.fn(),
} as unknown as ReturnType<typeof useWebhookLogs>;

describe('WebhookLogsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useWebhookLogs).mockReturnValue(base);
  });

  it('lista os webhooks recebidos com fonte, evento e payload', () => {
    vi.mocked(useWebhookLogs).mockReturnValue({
      ...base,
      total: 1,
      logs: [
        {
          id: 'w1',
          source: 'external_system',
          event: 'job.updated',
          payload: { job_id: 42 },
          status_code: null,
          error_message: null,
          created_at: '2026-12-05T15:30:00Z',
        },
      ],
    });

    render(<WebhookLogsPanel />);

    expect(screen.getByText('external_system')).toBeTruthy();
    expect(screen.getByText('job.updated')).toBeTruthy();
    expect(screen.getByText('{"job_id":42}')).toBeTruthy();
    expect(screen.getByText(/1 webhook/)).toBeTruthy();
  });

  it('diz "sem permissao" para quem a policy nao alcanca, nao "nada encontrado"', () => {
    vi.mocked(useWebhookLogs).mockReturnValue({ ...base, podeLer: false });

    render(<WebhookLogsPanel />);

    expect(
      screen.getByText(
        'Sem permissão para ver os webhooks recebidos: a leitura é restrita ao papel manager.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Nenhum webhook recebido ainda.')).toBeNull();
  });

  it('mostra o estado vazio quando o manager ainda nao recebeu webhook', () => {
    render(<WebhookLogsPanel />);

    expect(screen.getByText('Nenhum webhook recebido ainda.')).toBeTruthy();
    expect(screen.queryByText(/Sem permissão/)).toBeNull();
  });

  it('mostra carregando e erro da leitura', () => {
    vi.mocked(useWebhookLogs).mockReturnValue({ ...base, isLoading: true });
    const { unmount } = render(<WebhookLogsPanel />);
    expect(screen.getByText('Carregando webhooks recebidos…')).toBeTruthy();
    unmount();

    vi.mocked(useWebhookLogs).mockReturnValue({ ...base, error: new Error('timeout') });
    render(<WebhookLogsPanel />);
    expect(screen.getByText(/Não foi possível carregar os webhooks recebidos: timeout/)).toBeTruthy();
  });
});
