import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const schedulingState: Record<string, unknown> = {};

vi.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/calendar/daily' }),
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => schedulingState,
  useJobNavigation: () => ({}),
  useSchedulingConflicts: () => ({ conflicts: [] }),
  useSmartSequencingWithActions: () => ({ suggestions: [], applySequencing: vi.fn(), isApplying: false }),
}));

vi.mock('@/features/production', () => ({
  useMachineUtilization: () => ({ utilization: [] }),
}));

import DailyCalendar from './DailyCalendar';

function setScheduling(overrides: Record<string, unknown> = {}) {
  Object.keys(schedulingState).forEach((k) => delete schedulingState[k]);
  Object.assign(schedulingState, {
    jobs: [],
    techniques: [],
    machines: [],
    getTechniqueById: () => undefined,
    refetchJobs: vi.fn(),
    isLoading: false,
    error: null,
    ...overrides,
  });
}

describe('DailyCalendar — estado de carregamento', () => {
  beforeAll(() => {
    // jsdom nao implementa matchMedia, que o use-device consulta no mount.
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
    setScheduling();
  });

  it('mostra o esqueleto do calendario enquanto a leitura nao termina', () => {
    setScheduling({ isLoading: true });
    render(<DailyCalendar />);

    const status = screen.getByRole('status', { name: 'Carregando a agenda do dia' });
    expect(status).toBeInTheDocument();
    // O CalendarSkeleton monta as faixas da grade (cabecalho + 8 linhas).
    expect(status.querySelectorAll('[data-slot="skeleton"], .animate-pulse').length).toBeGreaterThan(1);
  });

  it('a falha de leitura continua tendo prioridade sobre o esqueleto', () => {
    setScheduling({ isLoading: true, error: new Error('falha') });
    render(<DailyCalendar />);

    expect(screen.queryByRole('status', { name: 'Carregando a agenda do dia' })).not.toBeInTheDocument();
    expect(screen.getByText(/Não foi possível carregar o calendário diário/)).toBeInTheDocument();
  });
});
