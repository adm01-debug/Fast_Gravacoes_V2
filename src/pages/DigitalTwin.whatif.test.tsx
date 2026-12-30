import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

// Etapa 171: guarda de que "Resetar Simulação" e "Iniciar What-If" têm ação real.
const { passthrough, toastSpy, kpi } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  toastSpy: vi.fn(),
  kpi: { value: { productivityByTechnique: [{ occupancyRate: 92.4 }], totalJobs: 37 } as any },
}));

vi.mock('react-helmet-async', () => ({ Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</> }));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: passthrough }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/digital-twin/FactoryFloorMap', () => ({ FactoryFloorMap: () => null }));
vi.mock('@/components/digital-twin/SupplyChainPanel', () => ({ SupplyChainPanel: () => null }));
vi.mock('@/components/digital-twin/CostSimulationCard', () => ({ CostSimulationCard: () => null }));
vi.mock('@/features/analytics/hooks/useKPIs', () => ({ useKPIs: () => ({ data: kpi.value, error: null }) }));
vi.mock('@/features/analytics/hooks/useEnergy', () => ({ useEnergy: () => ({ stats: null, hasError: false }) }));
vi.mock('@/features/auth', () => ({ useRBAC: () => ({ hasPermission: () => true }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: toastSpy }) }));

import DigitalTwin from './DigitalTwin';

describe('DigitalTwin - Etapa 171: acoes do What-If', () => {
  it('Resetar Simulação fica desabilitado ate existir uma fotografia', () => {
    render(<DigitalTwin />);
    expect(screen.getByRole('button', { name: /Resetar Simula/i })).toBeDisabled();
  });

  it('Iniciar What-If guarda a leitura e Resetar Simulação volta à leitura ao vivo', () => {
    render(<DigitalTwin />);
    const iniciar = screen.getByRole('button', { name: /What-If/ });
    fireEvent.click(iniciar);
    expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: 'What-If iniciado' }));

    const resetar = screen.getByRole('button', { name: /Resetar Simula/i });
    expect(resetar).not.toBeDisabled();
    fireEvent.click(resetar);
    expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: 'Simulação reiniciada' }));
    expect(screen.getByRole('button', { name: /Resetar Simula/i })).toBeDisabled();
  });
});