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

vi.mock('@/features/jobs', () => ({
  useArchivedJobs: () => ({
    data: estado.arquivadas,
    isLoading: estado.carregando,
    error: estado.erro,
    refetch: vi.fn(),
  }),
  useJobs: () => ({ data: [], refetch: vi.fn() }),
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
