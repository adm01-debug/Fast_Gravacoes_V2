import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

interface EstadoDoBanco {
  arquivadas: unknown[];
  maquinas: unknown[];
  erro: { message: string } | null;
}

const estado: EstadoDoBanco = { arquivadas: [], maquinas: [], erro: null };
const tabelasConsultadas: string[] = [];
const filtrosOr: string[] = [];

function criarBuilder(tabela: string) {
  const builder: Record<string, unknown> = {};
  const encadear = () => builder;
  for (const metodo of ['select', 'order', 'limit', 'gte', 'lte', 'in']) {
    builder[metodo] = encadear;
  }
  builder.or = (expressao: string) => {
    filtrosOr.push(expressao);
    return builder;
  };
  builder.then = (resolver: (r: { data: unknown; error: unknown }) => unknown) =>
    Promise.resolve(
      resolver(
        estado.erro
          ? { data: null, error: estado.erro }
          : { data: tabela === 'machines' ? estado.maquinas : estado.arquivadas, error: null },
      ),
    );
  return builder;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      tabelasConsultadas.push(tabela);
      return criarBuilder(tabela);
    },
  },
}));

import { ArchivedJobsTab } from './ArchivedJobsTab';

const OS_ARQUIVADA = {
  id: 'a1',
  order_number: 'OS-9001',
  client: 'Cliente Alfa',
  product: 'Caneca',
  quantity: 100,
  produced_quantity: 98,
  lost_pieces: 2,
  technique_id: 'laser',
  machine_id: 'm1',
  scheduled_date: '2026-11-20',
  status: 'finished',
  priority: 'high',
  archived_at: '2026-11-21T12:00:00.000Z',
  actual_start_time: '2026-11-20T11:00:00.000Z',
  actual_end_time: '2026-11-20T15:00:00.000Z',
  external_ref: 'BX-42',
  notes: 'Entrega combinada com o cliente',
  cancel_reason: null,
  children: { job_status_history: [{ id: 'h1' }, { id: 'h2' }], shipments: [] },
};

function renderizar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    React.createElement(QueryClientProvider, { client }, React.createElement(ArchivedJobsTab)),
  );
}

describe('ArchivedJobsTab', () => {
  beforeEach(() => {
    estado.arquivadas = [];
    estado.maquinas = [];
    estado.erro = null;
    tabelasConsultadas.length = 0;
    filtrosOr.length = 0;
  });

  it('lista a OS arquivada lendo archived_jobs e resolve o nome da máquina sem embed', async () => {
    estado.arquivadas = [OS_ARQUIVADA];
    estado.maquinas = [{ id: 'm1', name: 'Laser 01' }];

    renderizar();

    expect(await screen.findByText('OS-9001')).toBeInTheDocument();
    expect(screen.getByText('Cliente Alfa')).toBeInTheDocument();
    expect(screen.getByText('98/100')).toBeInTheDocument();
    expect(screen.getByText('Laser 01')).toBeInTheDocument();
    // Sem FK declarada, o embed do PostgREST volta PGRST200: a maquina vem de
    // uma segunda leitura, nao de archived_jobs(machines(...)).
    expect(tabelasConsultadas).toContain('archived_jobs');
    expect(tabelasConsultadas).toContain('machines');
  });

  it('abre o detalhe da OS arquivada com o pacote de filhos', async () => {
    estado.arquivadas = [OS_ARQUIVADA];
    estado.maquinas = [{ id: 'm1', name: 'Laser 01' }];

    renderizar();

    fireEvent.click(await screen.findByRole('button', { name: /Ver detalhes da OS arquivada OS-9001/i }));

    expect(await screen.findByText(/OS arquivada OS-9001/i)).toBeInTheDocument();
    expect(screen.getByText('BX-42')).toBeInTheDocument();
    expect(screen.getByText('job_status_history')).toBeInTheDocument();
    expect(screen.getByText('2 registro(s)')).toBeInTheDocument();
    // shipments veio vazio no pacote: nao deve aparecer como filho arquivado.
    expect(screen.queryByText('shipments')).not.toBeInTheDocument();
  });

  it('mostra estado vazio quando não há OS arquivada', async () => {
    renderizar();
    expect(await screen.findByText(/Nenhuma OS arquivada encontrada/i)).toBeInTheDocument();
  });

  it('mostra erro quando a leitura de archived_jobs falha', async () => {
    estado.erro = { message: 'permission denied for table archived_jobs' };
    renderizar();
    expect(await screen.findByText(/Não foi possível carregar as OS arquivadas/i)).toBeInTheDocument();
  });

  it('remove vírgula e parênteses da busca antes de montar o filtro or do PostgREST', async () => {
    renderizar();
    await screen.findByText(/Nenhuma OS arquivada encontrada/i);

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'Alfa,(x)' } });

    await waitFor(
      () => expect(filtrosOr.length).toBeGreaterThan(0),
      { timeout: 2000 },
    );
    expect(filtrosOr[0]).toBe(
      'order_number.ilike.%Alfax%,client.ilike.%Alfax%,product.ilike.%Alfax%',
    );
  });
});
