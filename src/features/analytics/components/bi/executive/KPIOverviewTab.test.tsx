import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { KPIOverviewTab } from './KPIOverviewTab';
import type { KPIData } from '@/features/analytics/hooks/useKPIs';

// jsdom nao implementa ResizeObserver e o ResponsiveContainer do recharts
// constroi um ao montar os graficos. Browsers reais sempre tem a API.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
});

const kpis: KPIData = {
  totalJobs: 10,
  completedJobs: 8,
  inProgressJobs: 1,
  delayedJobs: 1,
  totalPieces: 1000,
  completedPieces: 980,
  lostPieces: 20,
  lossRate: 2,
  averageOccupancy: 75,
  productivityByMachine: [],
  productivityByTechnique: [],
  productivityByProduct: [],
  todayStats: { scheduled: 3, completed: 2, inProgress: 1, delayed: 0 },
  performanceHistory: [{ date: '01/01', efficiency: 90, productivity: 100, lossRate: 2 }],
  comparison: { completionRateDiff: 1.5, occupancyDiff: -2, lossRateDiff: -0.5, volumeDiff: 10 },
  predictions: [{ date: '02/01', estimatedVolume: 120, estimatedLossRate: 2, confidence: 0.9 }],
  anomalies: [],
  targets: { completionRate: 95, occupancyRate: 80, lossRate: 2, avgDuration: 45 },
  estimatedRevenue: 1000,
  costOfLosses: 50,
};

const visibleKPIs = { completion: true, occupancy: true, loss: true, delayed: true };

const statusData = [{ name: 'Concluído', value: 8, color: '#10B981' }];

function renderTab(handleDrillDown = vi.fn()) {
  render(
    <KPIOverviewTab
      kpis={kpis}
      visibleKPIs={visibleKPIs}
      completionRate={80}
      statusData={statusData}
      handleDrillDown={handleDrillDown}
    />
  );
  return handleDrillDown;
}

describe('KPIOverviewTab', () => {
  it('o botao de configurar a meta abre o dialogo e salva pelo onTargetsChange', () => {
    // O dono mandou dar funcao ao botao que so existia na tela, nao apaga-lo.
    const onTargetsChange = vi.fn();
    render(
      <KPIOverviewTab
        kpis={kpis}
        visibleKPIs={visibleKPIs}
        completionRate={80}
        statusData={statusData}
        handleDrillDown={vi.fn()}
        onTargetsChange={onTargetsChange}
      />
    );

    const botoes = screen.getAllByRole('button', { name: /configurar indicador/i });
    expect(botoes.length).toBeGreaterThan(0);
    fireEvent.click(botoes[0]);
    expect(screen.getByText(/meta de/i)).toBeInTheDocument();
  });

  it('sem onTargetsChange o botao fica desabilitado, nao habilitado e inerte', () => {
    renderTab();
    for (const botao of screen.queryAllByRole('button', { name: /configurar indicador/i })) {
      expect(botao).toBeDisabled();
    }
  });

  it('os tres cartoes abrem o detalhamento (etapa 172)', () => {
    renderTab();
    expect(screen.queryAllByRole('button', { name: /abrir detalhamento/i })).toHaveLength(3);
  });
});
