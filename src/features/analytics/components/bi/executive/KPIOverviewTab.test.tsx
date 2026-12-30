import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

function renderTab(handleDrillDown = vi.fn(), onTargetsChange?: (patch: Record<string, number>) => void) {
  render(
    <KPIOverviewTab
      kpis={kpis}
      visibleKPIs={visibleKPIs}
      completionRate={80}
      statusData={statusData}
      handleDrillDown={handleDrillDown}
      onTargetsChange={onTargetsChange}
    />
  );
  return handleDrillDown;
}

describe('KPIOverviewTab', () => {
  it('renderiza "Configurar indicador" uma vez por indicador com meta', () => {
    renderTab(vi.fn(), vi.fn());

    expect(screen.getByText(/Taxa de Conclus/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /configurar indicador/i })).toHaveLength(2);
  });

  it('desabilita "Configurar indicador" quando o painel n?o pode gravar a meta', () => {
    renderTab();

    for (const botao of screen.getAllByRole('button', { name: /configurar indicador/i })) {
      expect(botao).toBeDisabled();
    }
  });

  it('grava a meta editada no callback do painel', async () => {
    const onTargetsChange = vi.fn();
    renderTab(vi.fn(), onTargetsChange);

    await userEvent.click(screen.getAllByRole('button', { name: /configurar indicador/i })[0]);

    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Meta (%)'), { target: { value: '92' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /salvar meta/i }));

    expect(onTargetsChange).toHaveBeenCalledWith({ completionRate: 92 });
  });

  it('recusa meta invalida e nao chama o callback', async () => {
    const onTargetsChange = vi.fn();
    renderTab(vi.fn(), onTargetsChange);

    await userEvent.click(screen.getAllByRole('button', { name: /configurar indicador/i })[0]);

    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Meta (%)'), { target: { value: '0' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /salvar meta/i }));

    expect(onTargetsChange).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/maior que zero/i)).toBeInTheDocument();
  });

  it('mantém o detalhamento do card de Índice de Perdas', () => {
    const handleDrillDown = renderTab();

    fireEvent.click(screen.getByText('Índice de Perdas'));

    expect(handleDrillDown).toHaveBeenCalledWith('TAXA DE PERDA', 'lost');
  });
});
