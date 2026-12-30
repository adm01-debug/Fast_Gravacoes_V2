// A.22.17: estados (carregando / erro / vazio), render e exportacao do KPIDashboard.
// A aba na URL e do KPIDashboard.aba.test; o conteudo das abas tem testes proprios.
import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import KPIDashboard from './KPIDashboard';

const { kpisMock, dadosMock, exportMock, refetchMock } = vi.hoisted(() => ({
  kpisMock: vi.fn(),
  dadosMock: vi.fn(),
  exportMock: vi.fn(),
  refetchMock: vi.fn(),
}));

vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/features/analytics/hooks/useKPIs', () => ({ useKPIs: kpisMock, formatDuration: () => '-' }));
vi.mock('@/features/production', () => ({ useOperatorProductivity: () => ({ operators: [], isLoading: false }) }));
vi.mock('@/features/jobs', () => ({ useSchedulingData: dadosMock }));
vi.mock('@/features/notifications', () => ({ useGoalAlerts: () => ({ goalAlerts: [] }) }));
vi.mock('@/features/admin', () => ({ useBIExport: () => ({ handleExport: exportMock }) }));
vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({ getConfig: () => null, updateConfig: vi.fn(), isUpdating: false }),
}));
vi.mock('@/components/voice/VoiceCommands', () => ({ VoiceButton: () => null }));
vi.mock('@/features/analytics/components/bi/drilldown/DrillDownDialog', () => ({ DrillDownDialog: () => null }));
vi.mock('@/features/analytics/components/bi/executive/KPIOverviewTab', () => ({
  KPIOverviewTab: () => <div data-testid="visao-geral" />,
}));

const kpis = {
  totalJobs: 4,
  completedJobs: 3,
  inProgressJobs: 1,
  delayedJobs: 0,
  targets: { completionRate: 90, occupancyRate: 80, lossRate: 5, avgDuration: 45 },
  performanceHistory: [],
  comparison: { completionRateDiff: 0, occupancyDiff: 0, lossRateDiff: 0, volumeDiff: 0 },
  predictions: [],
  anomalies: [],
  productivityByMachine: [],
  productivityByTechnique: [],
  productivityByProduct: [],
  todayStats: { scheduled: 0, completed: 0, inProgress: 0, delayed: 0 },
  totalPieces: 0,
  lossRate: 0,
  completedPieces: 0,
  inProgressPieces: 0,
  delayedPieces: 0,
  avgDuration: 0,
  estimatedRevenue: 0,
  costOfLosses: 0,
  occupancyRate: 0,
  onTimeRate: 0,
};

function renderizar(doKpi: Record<string, unknown> = {}, daAgenda: Record<string, unknown> = {}) {
  kpisMock.mockReturnValue({ data: kpis, periodJobs: [], isLoading: false, error: null, ...doKpi });
  dadosMock.mockReturnValue({ jobs: [], isLoading: false, error: null, refetchAll: refetchMock, ...daAgenda });
  return render(
    <MemoryRouter>
      <KPIDashboard />
    </MemoryRouter>,
  );
}

const titulo = () => screen.queryByRole('heading', { level: 1, name: 'Dashboard de KPIs' });

describe('KPIDashboard - render e estados', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('não mostra indicadores enquanto carrega', () => {
    renderizar({ data: undefined, isLoading: true });

    expect(titulo()).toBeNull();
    expect(screen.queryByText('Ainda não há dados de produção')).toBeNull();
  });

  it('falha de leitura oferece tentar novamente, sem parecer período vazio', () => {
    renderizar({}, { error: new Error('rede fora') });

    expect(screen.getByText('Não foi possível carregar os indicadores')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    expect(refetchMock).toHaveBeenCalledTimes(1);
    expect(titulo()).toBeNull();
  });

  it('sem dado diz o próximo passo', () => {
    renderizar({ data: undefined });

    expect(screen.getByText('Ainda não há dados de produção')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir o Kanban' })).toBeInTheDocument();
  });

  it('com dado mostra o título, o período e a visão geral', () => {
    renderizar();

    expect(titulo()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Todo o período/ })).toBeInTheDocument();
    expect(screen.getByTestId('visao-geral')).toBeInTheDocument();
  });

  it('trocar o período refaz a consulta', async () => {
    renderizar();

    fireEvent.keyDown(screen.getByRole('button', { name: /Todo o período/ }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Últimos 7 dias' }));

    expect(screen.getByRole('button', { name: /Últimos 7 dias/ })).toBeInTheDocument();
    expect(kpisMock).toHaveBeenLastCalledWith('week', {});
  });

  it('exportar CSV entrega os indicadores da tela', async () => {
    renderizar();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Exportar' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'CSV (.csv)' }));

    expect(exportMock).toHaveBeenCalledWith('csv', 'Indicadores_KPI', kpis);
  });
});
