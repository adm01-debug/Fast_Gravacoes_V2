import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import PendingQueue from './PendingQueue';
import { bulkDeleteBlocker, selectBulkDeleteTargets, selectHiddenDeleteTargets } from '@/features/jobs/lib/pending-queue';

const refetchAll = vi.fn();

const schedulingState: Record<string, unknown> = {
  jobs: [],
  techniques: [],
  machines: [],
  isLoading: false,
  isLoadingTechniques: false,
  error: null,
  refetchAll,
};

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/features/jobs', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    useSchedulingData: () => schedulingState,
    useAutoBufferPromotion: () => ({ triggerPromotion: vi.fn(), isPromoting: false, bufferTarget: 5 }),
    useSmartSequencingWithActions: () => ({ suggestions: [], actions: {} }),
  };
});

// A tabela da fila pagina no servidor (etapa 180). O simulado devolve a pagina
// com as mesmas OS pendentes da lista carregada, como o banco faria.
const paginatedState: { error: Error | null; page: number } = { error: null, page: 1 };
const goToPage = vi.fn();
const contagensState: { data?: { total: number; urgent: number; delayed: number; stuck: number } } = {};
vi.mock('@/features/jobs/hooks/usePaginatedJobs', () => ({
  useQueueCounts: () => ({ data: contagensState.data, refetch: vi.fn() }),
  usePaginatedJobs: () => {
    const pendentes = ['queue', 'ready', 'scheduled', 'delayed', 'rework'];
    const data = ((schedulingState.jobs as Array<{ status: string }>) ?? []).filter(j => pendentes.includes(j.status));
    return {
      // Como o hook real: pagina que falhou nao tem linhas nem total.
      data: paginatedState.error ? undefined : data,
      totalCount: paginatedState.error ? undefined : data.length,
      isLoading: false,
      error: paginatedState.error,
      refetch: vi.fn(),
      options: { page: paginatedState.page, pageSize: 20 },
      goToPage,
      setPageSize: vi.fn(),
      setSearch: vi.fn(),
      setFilters: vi.fn(),
      setSort: vi.fn(),
    };
  },
}));

vi.mock('@/features/admin', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, useDataExport: () => ({ exportData: vi.fn(), isExporting: false }) };
});

vi.mock('@/features/analytics/hooks/useLoadBalancingWithActions', () => ({
  useLoadBalancingWithActions: () => ({ suggestions: [], actions: {} }),
}));

vi.mock('@/hooks/useFuseSearch', () => ({ useFuseSearch: (items: unknown[]) => items }));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: () => ({ getTotalSize: () => 0, getVirtualItems: () => [] }),
}));

vi.mock('@/components/planning/pending-queue/PendingJobsView', () => ({
  PendingJobsView: ({ onSelectAll, tableContainerRef }: { onSelectAll: () => void; tableContainerRef: React.RefObject<HTMLDivElement> }) => (
    <div data-testid="pending-jobs-view" ref={tableContainerRef}>
      <button type="button" onClick={onSelectAll}>selecionar todos</button>
    </div>
  ),
}));

vi.mock('@/components/planning/pending-queue/SmartSuggestionsSection', () => ({
  SmartSuggestionsSection: () => <div data-testid="smart-suggestions" />,
}));

vi.mock('@/components/planning/PendingQueueStats', () => ({
  PendingQueueStats: () => <div data-testid="pending-stats" />,
}));

vi.mock('@/components/planning/AISuggestionDetails', () => ({
  AISuggestionDetails: () => null,
}));

vi.mock('@/components/jobs/JobDetailsModal', () => ({ JobDetailsModal: () => null }));

vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));

const { deleteIn, jobRows } = vi.hoisted(() => ({
  deleteIn: vi.fn(),
  jobRows: {} as Record<string, { status: string; produced_quantity: number; lost_pieces: number }>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_column: string, id: string) => ({
          maybeSingle: () => ({ data: jobRows[id] ? { id, ...jobRows[id] } : null, error: null }),
        }),
        in: (_column: string, ids: string[]) => ({
          data: ids.filter(id => jobRows[id]).map(id => ({ id, ...jobRows[id] })),
          error: null,
        }),
      }),
      delete: () => {
        let pending: string[] = [];
        const chain = {
          in: (column: string, ids: string[]) => {
            if (column === 'id') {
              pending = ids;
              deleteIn(ids);
            }
            return chain;
          },
          or: () => chain,
          select: () => ({ data: pending.map(id => ({ id })), error: null }),
        };
        return chain;
      },
    }),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const page = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
    <MemoryRouter>
      <PendingQueue />
    </MemoryRouter>
  </QueryClientProvider>
);

const renderPage = () => render(page());

describe('PendingQueue - estado de erro da fila (etapa 260)', () => {
  beforeEach(() => {
    refetchAll.mockClear();
    schedulingState.jobs = [];
    schedulingState.error = null;
    contagensState.data = undefined;
  });

  it('o cabecalho usa a contagem do banco, nao a da lista carregada', () => {
    contagensState.data = { total: 1234, urgent: 7, delayed: 0, stuck: 0 };
    renderPage();

    expect(screen.getByText(/7 urgentes/)).toBeInTheDocument();
    expect(screen.getByText(/1234 jobs na fila/)).toBeInTheDocument();
  });

  it('mostra bloco de erro com ação de tentar novamente no lugar da fila', () => {
    schedulingState.error = new Error('falha de leitura');
    renderPage();

    expect(screen.getByText('Não foi possível carregar a fila')).toBeInTheDocument();
    expect(screen.queryByText('Fila de Produção')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pending-jobs-view')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(refetchAll).toHaveBeenCalledTimes(1);
  });

  it('depois da nova tentativa bem-sucedida a fila volta na mesma montagem', () => {
    schedulingState.error = new Error('falha de leitura');
    const { rerender } = renderPage();

    expect(screen.getByText('Não foi possível carregar a fila')).toBeInTheDocument();

    refetchAll.mockImplementationOnce(() => {
      schedulingState.error = null;
    });
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(refetchAll).toHaveBeenCalledTimes(1);

    rerender(page());

    expect(screen.queryByText('Não foi possível carregar a fila')).not.toBeInTheDocument();
    expect(screen.getByText('Fila de Produção')).toBeInTheDocument();
    expect(screen.getByTestId('pending-jobs-view')).toBeInTheDocument();
  });

  it('sem erro e sem jobs mantém o estado vazio legítimo, não o de erro', () => {
    renderPage();

    expect(screen.getByText('Fila de Produção')).toBeInTheDocument();
    expect(screen.getByTestId('pending-jobs-view')).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar a fila')).not.toBeInTheDocument();
  });

  it('falha na pagina do servidor mostra erro no lugar da tabela, nao fila zerada (etapa 180)', () => {
    paginatedState.error = new Error('range falhou');
    try {
      renderPage();
      expect(screen.getByText('Não foi possível carregar esta página da fila')).toBeInTheDocument();
      expect(screen.queryByTestId('pending-jobs-view')).not.toBeInTheDocument();
    } finally {
      paginatedState.error = null;
    }
  });

  it('trocar de página volta a tabela ao topo', () => {
    schedulingState.jobs = [{ id: 'j1', order_number: 'OS-1', client: 'C', status: 'queue', priority: 'medium', technique_id: 't', quantity: 1 }];
    contagensState.data = { total: 45, urgent: 0, delayed: 0, stuck: 0 };
    try {
      const { rerender } = renderPage();
      screen.getByTestId('pending-jobs-view').scrollTop = 300;
      paginatedState.page = 2;
      rerender(page());
      expect(screen.getByTestId('pending-jobs-view').scrollTop).toBe(0);
    } finally {
      paginatedState.page = 1;
    }
  });

  it('erro numa pagina alem da primeira mantem o rodape para voltar', () => {
    paginatedState.error = new Error('range falhou');
    paginatedState.page = 2;
    contagensState.data = { total: 45, urgent: 0, delayed: 0, stuck: 0 };
    try {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Página anterior' }));
      expect(goToPage).toHaveBeenCalledWith(1);
    } finally {
      paginatedState.error = null;
      paginatedState.page = 1;
    }
  });

  it('com jobs renderiza a fila normal', () => {
    schedulingState.jobs = [{ id: 'j1', status: 'queue', priority: 'normal', technique_id: 't1' }];
    renderPage();

    expect(screen.getByText('Fila de Produção')).toBeInTheDocument();
    expect(screen.getByTestId('pending-jobs-view')).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar a fila')).not.toBeInTheDocument();
  });
});

    describe('bulkDeleteBlocker - regra do trigger de exclusão (etapas 036/037)', () => {
      it('impede OS com peças produzidas', () => {
        expect(bulkDeleteBlocker({ produced_quantity: 12, lost_pieces: 0, status: 'queue' }))
          .toMatch(/12 peça\(s\) produzida/);
      });

      it('impede OS com peças perdidas mesmo sem produzidas', () => {
        expect(bulkDeleteBlocker({ produced_quantity: 0, lost_pieces: 3, status: 'queue' }))
          .toMatch(/3 perdida/);
      });

      it('impede status fora de fila, agendada ou cancelada', () => {
        expect(bulkDeleteBlocker({ produced_quantity: 0, lost_pieces: 0, status: 'finished' }))
          .toMatch(/status "finished" não permite/);
      });

      it('libera OS em fila sem produção registrada', () => {
        expect(bulkDeleteBlocker({ produced_quantity: 0, lost_pieces: 0, status: 'queue' })).toBeNull();
      });
    });

          describe('selectBulkDeleteTargets - seleção sobrevive ao filtro (etapa 037)', () => {
            it('inclui OS marcadas que a busca atual escondeu', () => {
              const jobs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
              expect(selectBulkDeleteTargets(jobs, new Set(['a', 'c']))).toEqual([{ id: 'a' }, { id: 'c' }]);
            });

            it('ignora IDs que já não existem na lista carregada', () => {
              expect(selectBulkDeleteTargets([{ id: 'a' }], new Set(['a', 'fantasma']))).toEqual([{ id: 'a' }]);
            });

            it('sinaliza os alvos que o filtro atual esconde', () => {
              const targets = [{ id: 'a' }, { id: 'b' }];
              expect(selectHiddenDeleteTargets(targets, [{ id: 'a' }])).toEqual([{ id: 'b' }]);
              expect(selectHiddenDeleteTargets(targets, targets)).toEqual([]);
            });
          });

    describe('PendingQueue - aviso antes da exclusão em massa (etapa 037)', () => {
      beforeEach(() => {
        deleteIn.mockClear();
        for (const key of Object.keys(jobRows)) delete jobRows[key];
        schedulingState.error = null;
        schedulingState.jobs = [];
      });

      it('mostra o que será apagado, marca as impedidas e exclui só as permitidas', async () => {
        schedulingState.jobs = [
          { id: 'sem-producao', order_number: 'PED-1', status: 'queue', priority: 'normal', technique_id: 't1', produced_quantity: 0, lost_pieces: 0 },
          { id: 'com-producao', order_number: 'PED-2', status: 'queue', priority: 'normal', technique_id: 't1', produced_quantity: 40, lost_pieces: 2 },
        ];
        jobRows['sem-producao'] = { status: 'queue', produced_quantity: 0, lost_pieces: 0 };
        jobRows['com-producao'] = { status: 'queue', produced_quantity: 40, lost_pieces: 2 };
        renderPage();

        fireEvent.click(screen.getByRole('button', { name: /selecionar todos/i }));
        fireEvent.click(screen.getByRole('button', { name: /^Excluir$/i }));

        expect(await screen.findByText('Excluir 1 OS permanentemente?')).toBeInTheDocument();
        // As FKs production_losses/shipments sao RESTRICT: a OS com perda ou
        // expedicao registrada nao e apagada (o texto antigo prometia apagar).
        expect(screen.getByText(/Perdas de produ\u00e7\u00e3o e expedi\u00e7\u00f5es N\u00c3O s\u00e3o apagadas/i)).toBeInTheDocument();
        expect(screen.getByText(/PED-2 — 40 peça\(s\) produzida\(s\) e 2 perdida\(s\)/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /^Excluir 1 OS$/i }));

        await waitFor(() => expect(deleteIn).toHaveBeenCalledWith(['sem-producao']));
      });
    });