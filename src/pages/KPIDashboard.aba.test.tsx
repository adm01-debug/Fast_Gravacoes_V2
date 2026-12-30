import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

// A pagina inteira puxa queries do banco; o alvo aqui e' a aba na URL.
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/features/analytics/hooks/useKPIs', () => ({
  useKPIs: () => ({ data: { totalJobs: 4, completedJobs: 3, inProgressJobs: 1, delayedJobs: 0 }, periodJobs: [], isLoading: false, completionRate: 0, visibleKPIs: [], period: 'all', targets: {}, error: null }),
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

// Abas e conteudo viram markup minimo: o teste verifica qual aba esta ativa.
vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) => (
    <div data-value={value} data-testid="tabs">
      <button type="button" onClick={() => onValueChange('alerts')}>ir-para-alertas</button>
      {children}
    </div>
  ),
  TabsList: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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
