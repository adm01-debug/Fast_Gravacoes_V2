import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import ABCCostingDashboard from './ABCCostingDashboard';

const refetchAll = vi.fn();

const abcState: Record<string, unknown> = {
  activities: [],
  costPools: [],
  activityRates: [],
  jobCosts: [],
  jobs: [],
  techniques: [],
  isLoading: false,
  error: null,
  refetchAll,
  getJobCostSummary: () => null,
  getTechniqueCostSummary: () => [],
  totalBudget: 0,
  totalAllocatedCost: 0,
  averageUnitCost: 0,
  calculateJobCost: vi.fn(),
  calculateAllJobsCosts: vi.fn(),
  updateActivityRate: vi.fn(),
  updateCostPoolBudget: vi.fn(),
  createActivity: { mutate: vi.fn(), isPending: false },
  updateActivity: { mutate: vi.fn(), isPending: false },
  deactivateActivity: { mutate: vi.fn(), isPending: false },
  createCostPool: { mutate: vi.fn(), isPending: false },
  updateCostPool: { mutate: vi.fn(), isPending: false },
  deactivateCostPool: { mutate: vi.fn(), isPending: false },
  abcSettings: { labor_hours_factor: 1 },
  updateABCSettings: { mutate: vi.fn(), isPending: false },
};

vi.mock('@/hooks/useABCCosts', () => ({ useABCCosts: () => abcState }));
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/abc/ABCCostPoolsCard', () => ({ ABCCostPoolsCard: () => <div data-testid="abc-pools" /> }));
vi.mock('@/components/abc/ABCTechniqueChart', () => ({ ABCTechniqueChart: () => null }));
vi.mock('@/components/abc/ABCCostBreakdownChart', () => ({ ABCCostBreakdownChart: () => null }));
vi.mock('@/components/abc/ABCJobCostsTable', () => ({ ABCJobCostsTable: () => null }));
vi.mock('@/components/abc/ABCActivityRatesCard', () => ({ ABCActivityRatesCard: () => null }));
vi.mock('@/components/abc/ABCActivitiesCard', () => ({ ABCActivitiesCard: () => <div data-testid="abc-activities" /> }));
vi.mock('@/components/abc/AIFinancialAdvisor', () => ({ AIFinancialAdvisor: () => null }));

describe('ABCCostingDashboard — estado de erro (etapa 166)', () => {
  beforeEach(() => {
    refetchAll.mockClear();
    abcState.error = null;
    abcState.isLoading = false;
  });

  it('mostra bloco de erro no lugar dos custos quando a leitura falha', () => {
    abcState.error = new Error('falha de leitura');
    render(<MemoryRouter><ABCCostingDashboard /></MemoryRouter>);

    expect(screen.getByText('Não foi possível carregar os custos')).toBeInTheDocument();
    expect(screen.queryByTestId('abc-pools')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(refetchAll).toHaveBeenCalledTimes(1);
  });

  it('sem erro mantem a tela de custos, mesmo com lista vazia', () => {
    render(<MemoryRouter><ABCCostingDashboard /></MemoryRouter>);

    expect(screen.queryByText('Não foi possível carregar os custos')).not.toBeInTheDocument();
    expect(screen.getByTestId('abc-pools')).toBeInTheDocument();
  });

  it('a aba Configuração traz o cadastro de atividades', () => {
    render(<MemoryRouter><ABCCostingDashboard /></MemoryRouter>);

    expect(screen.queryByTestId('abc-activities')).not.toBeInTheDocument();
    // Radix Tabs troca a aba no mousedown do gatilho, nao no click sintetico.
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Configuração/i }));

    expect(screen.getByTestId('abc-activities')).toBeInTheDocument();
  });
});
