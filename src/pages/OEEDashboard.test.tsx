// A.22.17: render, estados (carregando / erro / sem dado) e exportacao do OEEDashboard.
// As abas e os graficos tem testes proprios; aqui o alvo e a tela.
import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OEEDashboard from './OEEDashboard';

const { useOEEMock, exportCsvMock, toastSuccessMock, toastErrorMock } = vi.hoisted(() => ({
  useOEEMock: vi.fn(),
  exportCsvMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key) }),
}));
vi.mock('sonner', () => ({ toast: { success: toastSuccessMock, error: toastErrorMock } }));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/components/voice/VoiceCommands', () => ({ VoiceButton: () => null }));
vi.mock('@/components/loading', () => ({
  KPIPageSkeleton: () => <div data-testid="carregando" />,
  ChartSkeleton: () => null,
  TableSkeleton: () => null,
}));
vi.mock('@/features/production', () => ({
  useOEE: useOEEMock,
  WORLD_CLASS_OEE: 85,
  useOEEAlerts: vi.fn(),
  useProductionLosses: () => ({ losses: [] }),
}));
vi.mock('@/features/analytics', () => ({
  OEEAuditPanel: () => null,
  OEEBenchmarkTooltip: () => null,
  OEEOverviewTab: () => <div data-testid="visao-geral" />,
  OEESimulatorPanel: () => null,
  OEEStudiosTab: () => null,
}));
vi.mock('@/features/analytics/components/oee/HyperInsights', () => ({ HyperInsights: () => null }));
vi.mock('@/features/analytics/lib/oeeReportExport', () => ({ exportOeeCsv: exportCsvMock, exportOeePdf: vi.fn() }));
vi.mock('@/features/admin', () => ({
  useDashboardPresets: () => ({ presets: [], savePreset: vi.fn(), deletePreset: vi.fn(), updatePreset: vi.fn() }),
}));
vi.mock('@/features/admin/hooks/useDashboardSettings', () => ({ useDashboardSettings: () => ({ thresholds: undefined }) }));
vi.mock('@/features/maintenance/hooks/useTPM', () => ({
  useTPM: () => ({ machines: [], maintenanceTypes: [], alerts: [], createSchedule: vi.fn(), resolveAlert: vi.fn() }),
}));
vi.mock('@/features/maintenance/components/CreateScheduleModal', () => ({ CreateScheduleModal: () => null }));
vi.mock('@/components/machines/MachineDowntimeTab', () => ({ MachineDowntimeTab: () => null }));

const dados = {
  hasOEEData: true,
  overallOEE: 72,
  overallAvailability: 90,
  overallPerformance: 85,
  overallQuality: 94,
  worldClassBenchmark: 85,
  comparison: { oeeChange: 2, availabilityChange: 1, performanceChange: 0, qualityChange: -1 },
  byMachine: [],
  byTechnique: [],
  byMaterial: [],
  byStudio: [],
  byShift: [],
  heatmapData: [],
  trendData: [],
  maintenanceAlerts: [],
  availabilityLosses: 10,
  performanceLosses: 15,
  qualityLosses: 6,
};

function renderizar(resultado: Record<string, unknown>) {
  useOEEMock.mockReturnValue({ data: null, isLoading: false, error: null, downloadReport: vi.fn(), ...resultado });
  return render(
    <MemoryRouter>
      <OEEDashboard />
    </MemoryRouter>,
  );
}

async function exportarCsv() {
  fireEvent.keyDown(screen.getByRole('button', { name: 'Exportar' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: /Dados CSV/ }));
}

describe('OEEDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mostra o esqueleto enquanto carrega', () => {
    renderizar({ isLoading: true });

    expect(screen.getByTestId('carregando')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });

  it('falha de leitura aparece como erro, não como "sem dado"', () => {
    renderizar({ error: new Error('rede fora') });

    expect(screen.getByText('Não foi possível carregar o OEE')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recarregar/ })).toBeInTheDocument();
    expect(screen.queryByTestId('visao-geral')).toBeNull();
  });

  it('sem dado mostra o aviso', () => {
    renderizar({});

    expect(screen.getByText('Não foi possível carregar os dados de OEE.')).toBeInTheDocument();
  });

  it('com dado abre na visão geral, com as abas e os filtros', () => {
    renderizar({ data: dados });

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Visão Geral' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('visao-geral')).toBeInTheDocument();
    for (const filtro of ['Período', 'Studio', 'Técnica', 'Máquina', 'Turno']) {
      expect(screen.getByRole('combobox', { name: filtro })).toBeInTheDocument();
    }
  });

  it('exporta o CSV com os dados da tela e confirma', async () => {
    renderizar({ data: dados });

    await exportarCsv();

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Relatório exportado com sucesso!'));
    expect(exportCsvMock).toHaveBeenCalledWith(dados);
  });

  it('falha na exportação vira erro, sem anunciar sucesso', async () => {
    exportCsvMock.mockImplementationOnce(() => {
      throw new Error('disco cheio');
    });
    renderizar({ data: dados });

    await exportarCsv();

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith('Não foi possível gerar o relatório.', { description: 'disco cheio' }),
    );
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });
});
