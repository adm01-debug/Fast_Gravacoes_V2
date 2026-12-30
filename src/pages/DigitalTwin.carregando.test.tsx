import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

// A.4.34: enquanto os indicadores carregavam, o gemeo digital afirmava
// "Sem leitura de ocupacao" -- indistinguivel de uma fabrica sem dado.
const estado = vi.hoisted(() => ({
  kpi: { data: null as unknown, error: null as unknown, isLoading: true },
  energia: { stats: null as unknown, hasError: false, isLoading: true },
}));

function Passthrough({ children }: { children?: React.ReactNode }) {
  return <div>{children}</div>;
}

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: Passthrough }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/digital-twin/FactoryFloorMap', () => ({ FactoryFloorMap: () => null }));
vi.mock('@/components/digital-twin/SupplyChainPanel', () => ({ SupplyChainPanel: () => null }));
vi.mock('@/components/digital-twin/CostSimulationCard', () => ({ CostSimulationCard: () => null }));
vi.mock('@/components/digital-twin/MaintenanceAlertsPanel', () => ({ MaintenanceAlertsPanel: () => null }));
vi.mock('@/features/analytics/hooks/useKPIs', () => ({ useKPIs: () => estado.kpi }));
vi.mock('@/features/analytics/hooks/useEnergy', () => ({ useEnergy: () => estado.energia }));
vi.mock('@/features/auth', () => ({ useRBAC: () => ({ hasPermission: () => true }) }));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), info: vi.fn(), error: vi.fn() }),
}));

import DigitalTwin from './DigitalTwin';

function renderizar() {
  return render(<MemoryRouter><DigitalTwin /></MemoryRouter>);
}

describe('DigitalTwin - estado de carregamento do painel (A.4.34)', () => {
  beforeEach(() => {
    estado.kpi = { data: null, error: null, isLoading: true };
    estado.energia = { stats: null, hasError: false, isLoading: true };
  });

  it('mostra esqueleto de carregamento em vez de "sem leitura"', () => {
    renderizar();
    expect(screen.getByLabelText('Carregando eficiencia global')).toBeInTheDocument();
    expect(screen.getByLabelText('Carregando consumo energetico')).toBeInTheDocument();
    expect(screen.getByLabelText('Carregando OS do periodo')).toBeInTheDocument();
    expect(screen.queryByText(/Sem leitura de ocupacao/)).not.toBeInTheDocument();
  });

  it('sem leitura de verdade, some o esqueleto e o veredito volta a "sem leitura"', () => {
    estado.kpi = { data: { productivityByTechnique: [], totalJobs: 0 }, error: null, isLoading: false };
    estado.energia = { stats: { totalConsumption: 0 }, hasError: false, isLoading: false };
    renderizar();
    expect(screen.queryByLabelText('Carregando eficiencia global')).not.toBeInTheDocument();
    expect(screen.getByText(/Sem leitura de ocupacao/)).toBeInTheDocument();
  });
});
