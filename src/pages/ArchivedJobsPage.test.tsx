import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const { passthrough } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: passthrough }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const estado = {
  arquivadas: [] as unknown[],
  // Lista da tabela `jobs` (OS em operacao). Vazia = nenhum numero em uso.
  ativas: [] as unknown[],
  erro: null as Error | null,
  carregando: false,
};
const refetchPaginado = vi.fn();

vi.mock('@/features/jobs', () => ({
  useArchivedJobs: () => ({
    data: estado.arquivadas,
    isLoading: estado.carregando,
    error: estado.erro,
    refetch: vi.fn(),
  }),
  useJobs: () => ({ data: estado.ativas, refetch: vi.fn() }),
  // A tela pagina `archived_jobs` no banco; aqui devolve a mesma lista do mock
  // de `useArchivedJobs` (o total sai do count exato da consulta).
  usePaginatedArchivedJobs: () => ({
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

const { rpc, from } = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(() => ({ insert: vi.fn(), delete: vi.fn(() => ({ eq: vi.fn() })) })),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from, rpc } }));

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
    estado.ativas = [];
    estado.erro = null;
    estado.carregando = false;
    vi.clearAllMocks();
    rpc.mockResolvedValue({ data: 'a1', error: null });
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

  it('deslizar o cartao revela o atalho de restaurar', () => {
    estado.arquivadas = [UMA_OS];
    renderizar();

    // O botao "Restaurar" sempre aparece; o atalho de deslize e' o segundo,
    // montado pelo preset e escondido atras do cartao.
    expect(screen.getAllByText('Restaurar')).toHaveLength(2);
  });

  // AT.47: reinserir em jobs e apagar do arquivo em duas chamadas deixava a OS
  // nas duas tabelas quando a segunda falhava.
  it('restaurar passa pela RPC transacional, sem INSERT e DELETE separados', async () => {
    estado.arquivadas = [UMA_OS];
    renderizar();

    await userEvent.click(screen.getByRole('button', { name: /restaurar/i }));

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('restaurar_job_arquivado', { p_job_id: 'a1' }));
    expect(from).not.toHaveBeenCalled();
  });

  it('erro na restauracao avisa e nao diz que a OS voltou', async () => {
    const { toast } = await import('sonner');
    rpc.mockResolvedValue({ data: null, error: { message: 'Seu perfil nao pode restaurar uma OS arquivada.' } });
    estado.arquivadas = [UMA_OS];
    renderizar();

    await userEvent.click(screen.getByRole('button', { name: /restaurar/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('nao oferece deslizar quando o numero ja esta em uso por uma OS ativa', () => {
    estado.arquivadas = [UMA_OS];
    estado.ativas = [{ id: 'b1', order_number: 'OS-900' }];
    renderizar();

    expect(screen.getByText('número em uso')).toBeInTheDocument();
    expect(screen.getAllByText('Restaurar')).toHaveLength(1);
  });
});
