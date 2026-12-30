import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const { deleteMany, toastSuccess, toastError } = vi.hoisted(() => ({
  deleteMany: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

const schedulingState: Record<string, unknown> = {
  jobs: [],
  techniques: [],
  machines: [],
  isLoading: false,
  isLoadingTechniques: false,
  getTechniqueById: () => undefined,
  getMachineById: () => undefined,
};

vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError, info: vi.fn(), warning: vi.fn() } }));

// URL de mentira, mas com estado: os testes do detalhe precisam que ela mude.
const url = vi.hoisted(() => {
  let params = new URLSearchParams();
  const ouvintes = new Set<() => void>();
  return {
    ler: () => params,
    ir: (destino: string | URLSearchParams) => {
      params = new URLSearchParams(destino);
      ouvintes.forEach((avisar) => avisar());
    },
    assinar: (avisar: () => void) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
  };
});

vi.mock('react-router-dom', async () => {
  const { useSyncExternalStore } = await vi.importActual<typeof import('react')>('react');
  return {
    useNavigate: () => vi.fn(),
    // F-A5: deep link /kanban?os=OS-123 (QR do scanner).
    useSearchParams: () => [useSyncExternalStore(url.assinar, url.ler), url.ir],
  };
});

vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DragOverlay: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  closestCorners: vi.fn(),
  KeyboardSensor: class {},
  PointerSensor: class {},
  useSensor: () => ({}),
  useSensors: () => [],
}));

vi.mock('@dnd-kit/sortable', () => ({ sortableKeyboardCoordinates: vi.fn() }));

vi.mock('@/hooks/useFuseSearch', () => ({ useFuseSearch: (items: unknown[]) => items }));

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// Cartao minimo que expoe selecao e identidade da OS, no lugar do card real.
vi.mock('@/components/kanban/DroppableColumn', () => ({
  DroppableColumn: ({
    jobs,
    selectedJobs,
    onSelectJob,
    onJobClick,
  }: {
    jobs: { id: string; order_number: string }[];
    selectedJobs: Set<string>;
    onSelectJob: (id: string) => void;
    onJobClick: (job: { id: string; order_number: string }) => void;
  }) => (
    <div>
      {jobs.map(job => (
        <button
          key={job.id}
          type="button"
          data-testid={`job-${job.id}`}
          data-selected={selectedJobs.has(job.id) ? 'sim' : 'nao'}
          onClick={() => onSelectJob(job.id)}
        >
          {job.order_number}
        </button>
      ))}
      {jobs.map(job => (
        <button key={`abrir-${job.id}`} type="button" onClick={() => onJobClick(job)}>
          abrir {job.order_number}
        </button>
      ))}
    </div>
  ),
}));

vi.mock('@/components/kanban/DragOverlayCard', () => ({ DragOverlayCard: () => null }));
vi.mock('@/components/kanban/KanbanMetricsBar', () => ({ KanbanMetricsBar: () => null }));
vi.mock('@/components/kanban/KanbanFiltersBar', () => ({ KanbanFiltersBar: () => null }));
vi.mock('@/components/kanban/KanbanAIAdvisor', () => ({ KanbanAIAdvisor: () => null }));
vi.mock('@/components/planning/SmartSequencingPanel', () => ({ SmartSequencingPanel: () => null }));
vi.mock('@/components/planning/LoadBalancingPanel', () => ({ LoadBalancingPanel: () => null }));
vi.mock('@/components/planning/PlanningEfficiencyDashboard', () => ({ PlanningEfficiencyDashboard: () => null }));
vi.mock('@/components/scheduling/StuckJobsPanel', () => ({ StuckJobsPanel: () => null }));
vi.mock('@/components/scheduling/CapacityHealthPanel', () => ({ CapacityHealthPanel: () => null }));
vi.mock('@/components/jobs/JobDetailsModal', () => ({
  JobDetailsModal: ({ job, open, onOpenChange, onNext }: {
    job: { order_number: string } | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onNext?: () => void;
  }) => open && job ? (
    <div role="dialog">
      modal da {job.order_number}
      <button type="button" onClick={() => onOpenChange(false)}>fechar</button>
      <button type="button" onClick={onNext}>proxima</button>
    </div>
  ) : null,
}));
vi.mock('@/components/jobs/FirstPieceQueue', () => ({ FirstPieceQueue: () => null }));
vi.mock('@/components/navigation/FavoritesManager', () => ({
  FavoriteButton: () => null,
  FavoritesDropdown: () => null,
}));

vi.mock('@/features/jobs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/jobs')>();
  return {
    ...actual,
    jobsService: { ...actual.jobsService, deleteMany: (ids: string[]) => deleteMany(ids) },
    useSchedulingData: () => schedulingState,
    useKanbanDragDrop: () => ({
      activeJob: null,
      isUpdating: false,
      handleDragStart: vi.fn(),
      handleDragOver: vi.fn(),
      handleDragEnd: vi.fn(),
      handleDragCancel: vi.fn(),
    }),
  };
});

// A.18.41: a exclusao em massa saiu do `window.confirm` e usa o dialogo do
// sistema; o mock devolve "confirmado" e registra a pergunta.
// Sem argumento no tipo: a asserção abaixo lê o objeto do diálogo (A.18.126).
const confirmMock = vi.fn<(pedido: unknown) => Promise<boolean>>(() => Promise.resolve(true));
vi.mock('@/contexts/ConfirmationContext', () => ({
  useConfirmation: () => ({ confirm: confirmMock }),
}));

import KanbanBoard from './KanbanBoard';

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <KanbanBoard />
    </QueryClientProvider>
  );

const makeJob = (id: string, orderNumber: string, status: string) => ({
  id,
  order_number: orderNumber,
  status,
  priority: 'medium',
  technique_id: 't1',
  machine_id: null,
  client: 'Cliente',
  product: 'Produto',
  quantity: 10,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});

describe('KanbanBoard - exclusao em massa (etapa 037)', () => {
  beforeEach(() => {
    deleteMany.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    confirmMock.mockClear();
    schedulingState.jobs = [makeJob('j1', 'PED-1', 'queue'), makeJob('j2', 'PED-2', 'production')];
  });

  it('mantem visivel e selecionada a OS que o banco recusou', async () => {
    deleteMany.mockResolvedValue({
      deleted: ['j1'],
      refused: [{ id: 'j2', reason: 'status "production" nao permite exclusao' }],
    });
    renderPage();

    fireEvent.click(screen.getByTestId('job-j1'));
    fireEvent.click(screen.getByTestId('job-j2'));
    fireEvent.click(screen.getByRole('button', { name: /Excluir/i }));

    await waitFor(() => expect(deleteMany).toHaveBeenCalledWith(['j1', 'j2']));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/1 jobs exclu.dos permanentemente/)));
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('status "production"'));

    // A recusada continua no quadro e marcada; sem isso o Kanban anunciava
    // exclusao de uma OS que nunca saiu do banco.
    expect(screen.getByTestId('job-j2')).toBeInTheDocument();
    expect(screen.getByTestId('job-j2')).toHaveAttribute('data-selected', 'sim');
    expect(screen.getByTestId('job-j1')).toHaveAttribute('data-selected', 'nao');
  });

  it('nao anuncia exclusao quando o banco nao apaga nenhuma linha', async () => {
    deleteMany.mockResolvedValue({
      deleted: [],
      refused: [{ id: 'j1', reason: 'a OS mudou de situacao ou o usuario nao tem permissao de exclusao' }],
    });
    renderPage();

    fireEvent.click(screen.getByTestId('job-j1'));
    fireEvent.click(screen.getByRole('button', { name: /Excluir/i }));

    await waitFor(() => expect(deleteMany).toHaveBeenCalledWith(['j1']));

    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/foram exclu/));
    expect(screen.getByTestId('job-j1')).toHaveAttribute('data-selected', 'sim');
  });

  it('avisa quando a chamada de exclusao falha na API', async () => {
    deleteMany.mockRejectedValue(new Error('falha de rede'));
    renderPage();

    fireEvent.click(screen.getByTestId('job-j1'));
    fireEvent.click(screen.getByRole('button', { name: /Excluir/i }));

    await waitFor(() => expect(deleteMany).toHaveBeenCalledWith(['j1']));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining('falha de rede')));
    expect(toastSuccess).not.toHaveBeenCalled();
    // Nada saiu do banco: a OS continua no quadro e continua marcada.
    expect(screen.getByTestId('job-j1')).toHaveAttribute('data-selected', 'sim');
  });

  it('nomeia objeto e quantidade na confirmacao da exclusao (A.18.126)', async () => {
    deleteMany.mockResolvedValue({ deleted: ['j1'], refused: [] });
    renderPage();

    fireEvent.click(screen.getByTestId('job-j1'));
    fireEvent.click(screen.getByRole('button', { name: /Excluir/i }));

    await waitFor(() => expect(confirmMock).toHaveBeenCalled());
    const pedido = confirmMock.mock.calls[0][0] as { title: string; description: string };
    expect(pedido.title).toMatch(/este job/i);
    expect(pedido.description).toContain('Cliente');
    expect(pedido.description).toContain('Produto');
    expect(pedido.description).toContain('não tem desfazer');
  });
});

describe('KanbanBoard - o detalhe segue a OS do endereco', () => {
  beforeEach(() => {
    url.ir('');
    schedulingState.jobs = [makeJob('j1', 'OS-001', 'queue'), makeJob('j2', 'OS-002', 'queue')];
  });

  // A fila de primeiras pecas abre por link: mostrar a OS anterior fazia aprovar a peca errada.
  it('abre a OS do link mesmo depois de outro cartao ter sido aberto', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'abrir OS-001' }));
    fireEvent.click(screen.getByRole('button', { name: 'fechar' }));

    act(() => url.ir('modal=job&id=j2'));

    expect(screen.getByRole('dialog')).toHaveTextContent('modal da OS-002');
  });

  it('a seta de proxima troca a OS aberta pelo cartao', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'abrir OS-001' }));
    fireEvent.click(screen.getByRole('button', { name: 'proxima' }));

    expect(screen.getByRole('dialog')).toHaveTextContent('modal da OS-002');
  });
});
