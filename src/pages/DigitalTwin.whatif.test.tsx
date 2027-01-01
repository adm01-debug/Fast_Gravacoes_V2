import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

// Etapa 171: guarda de que "Resetar Simulacao" e "Iniciar What-If" tem acao real.
const { toastSpy, kpi } = vi.hoisted(() => ({
  toastSpy: vi.fn(),
  kpi: { value: { productivityByTechnique: [{ occupancyRate: 92.4 }], totalJobs: 37 } },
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
vi.mock('@/features/analytics/hooks/useKPIs', () => ({ useKPIs: () => ({ data: kpi.value, error: null }) }));
vi.mock('@/features/analytics/hooks/useEnergy', () => ({ useEnergy: () => ({ stats: null, hasError: false }) }));
vi.mock('@/features/auth', () => ({ useRBAC: () => ({ hasPermission: () => true }) }));
vi.mock('sonner', () => ({
  toast: Object.assign(toastSpy, { success: toastSpy, info: toastSpy, error: toastSpy }),
}));

import DigitalTwin from './DigitalTwin';

describe('DigitalTwin - Etapa 171: acoes do What-If', () => {
  it('Resetar Simulacao fica desabilitado ate existir uma fotografia', () => {
    render(<MemoryRouter><DigitalTwin /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /Resetar Simula/i })).toBeDisabled();
  });

  it('Iniciar What-If guarda a leitura e Resetar Simulacao volta a leitura ao vivo', () => {
    render(<MemoryRouter><DigitalTwin /></MemoryRouter>);
    const resetar = screen.getByRole('button', { name: /Resetar Simula/i });
    expect(resetar).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /What-If/ }));
    expect(toastSpy).toHaveBeenCalled();
    expect(resetar).not.toBeDisabled();

    fireEvent.click(resetar);
    expect(resetar).toBeDisabled();
  });

  it('sem leitura de OEE avisa e nao inicia o cenario', () => {
    const comLeitura = kpi.value;
    kpi.value = { productivityByTechnique: [], totalJobs: 0 };
    render(<MemoryRouter><DigitalTwin /></MemoryRouter>);
    toastSpy.mockClear();

    fireEvent.click(screen.getByRole('button', { name: /What-If/ }));

    expect(toastSpy).toHaveBeenCalledWith(expect.stringMatching(/sem leitura/i));
    expect(screen.getByRole('button', { name: /Resetar Simula/i })).toBeDisabled();
    kpi.value = comLeitura;
  });
});