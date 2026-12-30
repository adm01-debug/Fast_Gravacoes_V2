import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TPMNotificationLogs } from './TPMNotificationLogs';

const rows = [
  {
    id: '1',
    machine_id: 'm1',
    channel: 'email',
    severity: 'critical',
    recipient: 'a@b.c',
    status: 'success',
    error_message: null,
    sent_at: '2026-11-26T12:00:00.000Z',
    machine: { name: 'Maquina A', code: 'M-01' },
  },
  {
    id: '2',
    machine_id: 'm1',
    channel: 'whatsapp',
    severity: 'due',
    recipient: 'x',
    status: 'provider_not_configured',
    error_message: "Canal 'whatsapp' sem provedor de envio configurado",
    sent_at: null,
    machine: { name: 'Maquina A', code: 'M-01' },
  },
  {
    id: '3',
    machine_id: 'm1',
    channel: 'email',
    // Severidade que o banco nao grava em lugar nenhum: so este caso cai no
    // rotulo generico. 'warning'/'info'/'low' tem rotulo proprio (os gatilhos
    // enfileiram esses valores de verdade).
    severity: 'xpto',
    recipient: 'y',
    status: 'failure',
    error_message: 'Falha ao enviar e-mail: 500',
    sent_at: null,
    machine: { name: 'Maquina A', code: 'M-01' },
  },
];

// A.18b.8: a tabela usa useInfiniteScroll (.select().order().range()).
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({
          range: async () => ({ data: rows, error: null }),
        }),
      }),
    }),
  },
}));

function renderComponent() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TPMNotificationLogs />
    </QueryClientProvider>,
  );
}

describe('TPMNotificationLogs', () => {
  it('distingue canal sem provedor de falha de entrega', async () => {
    renderComponent();

    expect(await screen.findByText('Sucesso')).toBeInTheDocument();
    // Etapa 016: canal sem provedor nao pode aparecer igual a falha de entrega.
    expect(screen.getByText('Sem provedor')).toBeInTheDocument();
    expect(screen.getByText('Falha')).toBeInTheDocument();
  });

  it('mostra a severidade em portugues e nunca o valor cru', async () => {
    renderComponent();

    expect(await screen.findByText('Críticas')).toBeInTheDocument();
    expect(screen.getByText('Vence Hoje')).toBeInTheDocument();
    // So o valor que o banco nao grava cai no rotulo generico.
    expect(screen.getByText('Desconhecida')).toBeInTheDocument();
    expect(screen.queryByText('critical')).not.toBeInTheDocument();
    expect(screen.queryByText('xpto')).not.toBeInTheDocument();
  });

  it('filtra pela severidade em portugues que o usuario ve na tela', async () => {
    const user = userEvent.setup();
    renderComponent();

    expect(await screen.findByText('Críticas')).toBeInTheDocument();
    // "Críticas" nao e substring de nenhum valor cru da linha: so filtra se o
    // filtro olhar o rotulo exibido.
    await user.type(
      screen.getByPlaceholderText('Filtrar por máquina, severidade ou canal...'),
      'Críticas',
    );

    await waitFor(() => expect(screen.queryByText('Vence Hoje')).not.toBeInTheDocument());
    expect(screen.getByText('Críticas')).toBeInTheDocument();
    expect(screen.getByText('M-01')).toBeInTheDocument();
    expect(screen.queryByText('Desconhecida')).not.toBeInTheDocument();
  });

  it('exporta o CSV com a severidade em portugues', async () => {
    const blobs: Blob[] = [];
    const criar = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:csv';
    });
    Object.assign(URL, { createObjectURL: criar });
    const user = userEvent.setup();
    renderComponent();

    expect(await screen.findByText('Críticas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Exportar CSV/ }));

    expect(criar).toHaveBeenCalledTimes(1);
    const csv = await blobs[0].text();
    expect(csv).toContain('"Críticas"');
    expect(csv).toContain('"Vence Hoje"');
    expect(csv).not.toContain('"critical"');
    expect(csv).not.toContain('"due"');
  });

  it('fecha o historico quando a ultima pagina vem incompleta', async () => {
    renderComponent();

    expect(await screen.findByText('Sucesso')).toBeInTheDocument();
    // 3 linhas < 50 por pagina => nao existe proxima pagina (A.18b.8).
    expect(await screen.findByText(/fim do histórico/)).toBeInTheDocument();
  });
});