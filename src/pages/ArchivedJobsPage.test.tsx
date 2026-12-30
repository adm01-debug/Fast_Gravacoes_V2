import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const { passthrough } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: passthrough }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const estado = { arquivadas: [] as unknown[], erro: null as Error | null, carregando: false };
const refetchPaginado = vi.fn();

vi.mock('@/features/jobs', () => ({
  useArchivedJobs: () => ({
    data: estado.arquivadas,
    isLoading: estado.carregando,
    error: estado.erro,
    refetch: vi.fn(),
  }),
  useJobs: () => ({ data: [], refetch: vi.fn() }),
  // A pagina le a lista paginada no banco para paginar e filtrar; aqui devolve
  // a mesma lista do mock de archived_jobs.
  usePaginatedJobs: () => ({
    data: estado.arquivadas,
    totalCount: estado.arquivadas.length,
    isLoading: estado.carregando,
    error: null,
    refetch: refetchPaginado,
    options: { page: 1, pageSize: 20 },
    goToPage: vi.fn(),
    setPageSize: vi.fn(),
    setSearch: vi.fn(),
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(() => ({ insert: vi.fn(), delete: vi.fn(() => ({ eq: vi.fn() })) })) },
}));

import ArchivedJobsPage from './ArchivedJobsPage';

const renderizar = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ArchivedJobsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const UMA_OS = {
  id: 'a1',
  order_number: 'OS-900',
  client: 'Cliente Alfa',
  product: 'Caixa rígida',
  quantity: 500,
  produced_quantity: 498,
  lost_pieces: 2,
  scheduled_date: '2026-11-01',
  actual_end_time: '2026-11-02T14:30:00.000Z',
  archived_at: '2026-12-01T10:00:00.000Z',
  children: {},
};

describe('ArchivedJobsPage', () => {
  beforeEach(() => {
    estado.arquivadas = [];
    estado.erro = null;
    estado.carregando = false;
  });

  it('mostra a OS arquivada com a producao registrada', () => {
    estado.arquivadas = [UMA_OS];
    renderizar();

    expect(screen.getByText('OS OS-900')).toBeInTheDocument();
    expect(screen.getByText('Cliente Alfa')).toBeInTheDocument();
    expect(screen.getByText(/Produzido 498 \/ 500/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /restaurar/i })).toBeInTheDocument();
  });

  it('pagina de verdade: o rodape mostra o total e o corte, nao um teto fixo', () => {
    estado.arquivadas = [UMA_OS];
    renderizar();
    expect(screen.getByText(/1–1 de 1 arquivada/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /próxima página/i })).toBeDisabled();
  });

  // Sem este ramo, arquivar seria o mesmo que apagar: a OS sai da operacao e
  // nao existe tela que mostre onde ela foi parar.
  it('falha de leitura pede nova tentativa em vez de afirmar que nada foi arquivado', () => {
    estado.erro = new Error('Failed to fetch');
    renderizar();

    expect(screen.getByText('Não foi possível carregar as OS arquivadas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma OS arquivada ainda')).not.toBeInTheDocument();
  });

  it('lista vazia de verdade explica como arquivar', () => {
    renderizar();
    expect(screen.getByText('Nenhuma OS arquivada ainda')).toBeInTheDocument();
  });
});
