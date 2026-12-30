import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

// A pagina inteira puxa queries do banco; o alvo aqui e' a aba na URL.
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/features/analytics/hooks/useKPIs', () => ({
  useKPIs: () => ({ data: { totalJobs: 4, completedJobs: 3, inProgressJobs: 1, delayedJobs: 0, targets: { completionRate: 90, occupancyRate: 80, lossRate: 5, avgDuration: 45 }, performanceHistory: [], comparison: { completionRateDiff: 0, occupancyDiff: 0, lossRateDiff: 0, volumeDiff: 0 }, predictions: [], anomalies: [], productivityByMachine: [], productivityByTechnique: [], productivityByProduct: [], todayStats: { scheduled: 0, completed: 0, inProgress: 0, delayed: 0 }, totalPieces: 0, piecesWithLoss: 0, lossRate: 0, completedPieces: 0, inProgressPieces: 0, delayedPieces: 0, avgDuration: 0, estimatedRevenue: 0, costOfLosses: 0, occupiedMinutes: 0, availableMinutes: 0, occupancyRate: 0, onTimeRate: 0 }, periodJobs: [], isLoading: false, completionRate: 0, visibleKPIs: [], period: 'all', error: null }),
  formatDuration: () => '-',
}));
vi.mock('@/features/production', () => ({ useOperatorProductivity: () => ({ operators: [], data: [], isLoading: false }) }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u-1' }, role: 'admin' }) }));
vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({ machines: [], techniques: [], jobs: [], error: null, refetchAll: vi.fn() }),
}));
vi.mock('@/features/notifications', () => ({ useGoalAlerts: () => ({ goalAlerts: [], alerts: [], isLoading: false }) }));
vi.mock('@/features/admin', () => ({ useBIExport: () => ({ handleExport: vi.fn(), export: vi.fn(), isExporting: false }) }));
vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({ getConfig: () => null, updateConfig: vi.fn(), isUpdating: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// A pagina traz o botao de voz, que usa React Query; o alvo do teste nao e' o botao.
vi.mock('@/components/voice/VoiceCommands', () => ({ VoiceButton: () => null }));

// Abas viram markup minimo e o conteudo das abas nao renderiza: o alvo e' a aba na URL.
vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) => (
    <div data-value={value} data-testid="tabs">
      <button type="button" onClick={() => onValueChange('alerts')}>ir-para-alertas</button>
      {children}
    </div>
  ),
  TabsList: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsContent: () => null,
}));

import KPIDashboard from './KPIDashboard';

function EspiaoUrl() {
  const { pathname, search } = useLocation();
  return <span data-testid="url">{pathname + search}</span>;
}

function renderizarNo(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <KPIDashboard />
      <EspiaoUrl />
    </MemoryRouter>,
  );
}

describe('KPIDashboard - aba na URL (A.18.45)', () => {
  it('abre na aba pedida pelo link', () => {
    renderizarNo('/kpis?tab=machines');
    expect(screen.getByTestId('tabs').getAttribute('data-value')).toBe('machines');
  });

  it('grava a aba clicada no ?tab= sem empilhar historico', () => {
    renderizarNo('/kpis');
    expect(screen.getByTestId('tabs').getAttribute('data-value')).toBe('overview');

    fireEvent.click(screen.getByText('ir-para-alertas'));

    expect(screen.getByTestId('tabs').getAttribute('data-value')).toBe('alerts');
    expect(screen.getByTestId('url').textContent).toBe('/kpis?tab=alerts');
  });
});
