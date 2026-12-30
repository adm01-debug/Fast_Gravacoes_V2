import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const dashboardState: Record<string, unknown> = {};

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/' }),
  // A.18.46: a aba do dashboard vive em ?tab= (useTabParam).
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key }),
}));

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/features/production', () => ({
  useOperatorDashboardData: () => dashboardState,
  usePerformanceMetrics: () => ({ metrics: {} }),
}));

const authState: Record<string, unknown> = {};

vi.mock('@/features/auth', () => ({ useAuth: () => authState }));

vi.mock('@/hooks/useDashboardLayout', () => ({
  useDashboardLayout: () => ({
    widgets: [],
    isEditMode: false,
    setIsEditMode: vi.fn(),
    reorderWidgets: vi.fn(),
    toggleWidgetVisibility: vi.fn(),
    resetLayout: vi.fn(),
    getWidgetsBySection: () => [],
  }),
}));

vi.mock('@/hooks/useSmartDelayAlerts', () => ({ useSmartDelayAlerts: vi.fn() }));

vi.mock('@/components/activity/ActivityLog', () => ({
  ActivityLog: () => null,
  useRecentActivity: () => ({ entries: [], isLoading: false }),
}));

vi.mock('@/components/dashboard/DraggableWidget', () => ({ DraggableWidget: () => null }));
vi.mock('@/components/dashboard/DashboardEditControls', () => ({ DashboardEditControls: () => null }));
vi.mock('@/components/dashboard/SortableWidgetSection', () => ({
  SortableWidgetSection: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/dashboard/GamificationBanner', () => ({ GamificationBanner: () => null }));
vi.mock('@/components/dashboard/DashboardExport', () => ({ DashboardExport: () => null }));
vi.mock('@/components/navigation/FavoritesManager', () => ({
  FavoritesDropdown: () => null,
  FavoriteButton: () => null,
}));
vi.mock('@/components/offline/OfflineBanner', () => ({ OfflineBanner: () => null, ConnectionStatus: () => null }));
vi.mock('@/components/voice/VoiceCommands', () => ({ VoiceButton: () => null }));
vi.mock('@/components/ui/date-range-picker', () => ({ DateRangePicker: () => null }));
vi.mock('@/components/ui/scroll-area', () => ({
  ScrollArea: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/loading', () => ({
  StatsCardSkeleton: () => null,
  ContentTransition: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import Index from './Index';

const EMPTY_STATS = {
  todayScheduled: 0,
  scheduled: 0,
  inProgress: 0,
  todayCompleted: 0,
  completedPieces: 0,
  delayed: 0,
};

function setDashboard(overrides: Record<string, unknown> = {}) {
  Object.keys(dashboardState).forEach((k) => delete dashboardState[k]);
  Object.assign(dashboardState, {
    stats: EMPTY_STATS,
    machines: [],
    isLoading: false,
    isOperator: false,
    isCoordinator: true,
    ...overrides,
  });
}

function setAuth(overrides: Record<string, unknown> = {}) {
  Object.keys(authState).forEach((k) => delete authState[k]);
  Object.assign(authState, {
    profile: { full_name: 'Teste' },
    role: 'coordinator',
    isLoading: false,
    ...overrides,
  });
}

describe('Dashboard — cartão de Ações Rápidas', () => {
  beforeAll(() => {
    if (!window.matchMedia) {
      window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia;
    }
  });

  beforeEach(() => {
    localStorage.clear();
    setDashboard();
    setAuth();
  });

  it('mostra o cartão na visão geral com as quatro entradas navegáveis', () => {
    render(<Index />);

    expect(screen.getByText('Ações Rápidas')).toBeInTheDocument();

    const destinos: Array<[string, string]> = [
      ['Novo Job', '/new-job'],
      ['Calendário', '/calendar/daily'],
      ['Kanban', '/kanban'],
      ['KPIs', '/kpis'],
    ];

    for (const [label, href] of destinos) {
      const link = screen.getByText(label).closest('a');
      expect(link, `link de ${label}`).not.toBeNull();
      expect(link).toHaveAttribute('href', href);
    }
  });

  // /new-job, /calendar/daily e /kpis exigem coordinator|manager em
  // AppRoutes; para o operador esses tres atalhos caiam em "acesso negado".
  it('para o operador mostra só o atalho que o papel alcança', () => {
    setAuth({ role: 'operator' });
    render(<Index />);

    expect(screen.getByText('Kanban').closest('a')).toHaveAttribute('href', '/kanban');
    expect(screen.queryByText('Novo Job')).not.toBeInTheDocument();
    expect(screen.queryByText('Calendário')).not.toBeInTheDocument();
    expect(screen.queryByText('KPIs')).not.toBeInTheDocument();
  });

  it('para o admin mostra os quatro atalhos', () => {
    setAuth({ role: 'admin' });
    render(<Index />);

    for (const label of ['Novo Job', 'Calendário', 'Kanban', 'KPIs']) {
      expect(screen.getByText(label), `atalho ${label}`).toBeInTheDocument();
    }
  });
});
