import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

// Etapa 172: cada cartao de indicador abre o detalhamento (drill-down).
const handleDrillDown = vi.fn();

// Recharts precisa de ResizeObserver no jsdom.
beforeAll(() => {
  (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});

vi.mock('@/components/ui/kpi-tooltip', () => ({ KPITooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  KPI_DEFINITIONS: { completionRate: {}, occupancyRate: {}, lossRate: {} },
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

import { KPIOverviewTab } from './KPIOverviewTab';

const kpis: any = {
  completionRate: 88, averageOccupancy: 71, lossRate: 2.4,
  comparison: { completionRateDiff: 1, occupancyDiff: -1, lossRateDiff: 0.2, volumeDiff: 3 },
  targets: { completionRate: 90, occupancyRate: 85, lossRate: 3 },
  todayStats: { scheduled: 12, inProgress: 4 },
  volumeDiff: 3, predictions: [],
};

describe('KPIOverviewTab - Etapa 172: drill-down nos tres cartoes', () => {
  it('Taxa de Conclusao abre o detalhamento de jobs finalizados', () => {
    render(<KPIOverviewTab kpis={kpis} visibleKPIs={{ completion: true, occupancy: true, loss: true }} completionRate={88} statusData={[]} handleDrillDown={handleDrillDown} />);
    fireEvent.click(screen.getByRole('button', { name: /Taxa de Conclusão/i }));
    expect(handleDrillDown).toHaveBeenCalledWith('TAXA DE CONCLUSÃO', 'finished');
  });

  it('Ocupacao Media abre o detalhamento de producao', () => {
    handleDrillDown.mockClear();
    render(<KPIOverviewTab kpis={kpis} visibleKPIs={{ completion: true, occupancy: true, loss: true }} completionRate={88} statusData={[]} handleDrillDown={handleDrillDown} />);
    fireEvent.click(screen.getByRole('button', { name: /Ocupação Média/i }));
    expect(handleDrillDown).toHaveBeenCalledWith('OCUPAÇÃO MÉDIA', 'production');
  });

  it('Indice de Perdas continua abrindo o detalhamento de perdas', () => {
    handleDrillDown.mockClear();
    render(<KPIOverviewTab kpis={kpis} visibleKPIs={{ completion: true, occupancy: true, loss: true }} completionRate={88} statusData={[]} handleDrillDown={handleDrillDown} />);
    fireEvent.click(screen.getByRole('button', { name: /Índice de Perdas/i }));
    expect(handleDrillDown).toHaveBeenCalledWith('TAXA DE PERDA', 'lost');
  });
});