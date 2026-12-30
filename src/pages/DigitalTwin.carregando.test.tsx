import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

// A.4.34: enquanto os KPIs nao chegam a tela nao pode afirmar "sem leitura".
const { kpi } = vi.hoisted(() => ({
  kpi: { data: null as null | object, isLoading: true },
}));

function Passthrough({ children }: { children?: React.ReactNode }) {
  return <div>{children}</div>;
}

vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: Passthrough }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/digital-twin/FactoryFloorMap', () => ({ FactoryFloorMap: () => null }));
vi.mock('@/components/digital-twin/SupplyChainPanel', () => ({ SupplyChainPanel: () => null }));
vi.mock('@/components/digital-twin/CostSimulationCard', () => ({ CostSimulationCard: () => null }));
vi.mock('@/components/digital-twin/MaintenanceAlertsPanel', () => ({ MaintenanceAlertsPanel: () => null }));
vi.mock('@/features/analytics/hooks/useKPIs', () => ({
  useKPIs: () => ({ data: kpi.data, isLoading: kpi.isLoading, error: null }),
}));
vi.mock('@/features/analytics/hooks/useEnergy', () => ({ useEnergy: () => ({ stats: null, hasError: false }) }));
vi.mock('@/features/auth', () => ({ useRBAC: () => ({ hasPermission: () => true }) }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), info: vi.fn(), error: vi.fn() }) }));

import DigitalTwin from './DigitalTwin';

describe('DigitalTwin - A.4.34 carregamento dos KPIs', () => {
  it('mostra carregamento em vez de "sem leitura" enquanto busca', () => {
    kpi.data = null;
    kpi.isLoading = true;
    render(<MemoryRouter><DigitalTwin /></MemoryRouter>);
    expect(screen.getAllByText('Carregando leitura').length).toBeGreaterThan(0);
    expect(screen.queryByText('Sem leitura de ocupacao')).not.toBeInTheDocument();
  });

  it('depois da busca, sem dado, volta a dizer que nao ha leitura', () => {
    kpi.data = null;
    kpi.isLoading = false;
    render(<MemoryRouter><DigitalTwin /></MemoryRouter>);
    expect(screen.queryByText('Carregando leitura')).not.toBeInTheDocument();
    expect(screen.getAllByText('Sem leitura de ocupacao').length).toBeGreaterThan(0);
  });
});
