import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const thresholdsRef: { value?: Record<string, unknown> } = {};
vi.mock('@/features/admin/hooks/useDashboardSettings', () => ({
  useDashboardSettings: () => ({ thresholds: thresholdsRef.value }),
}));
vi.mock('@/hooks/useABCCosts', () => ({ useABCCosts: () => ({ averageUnitCost: 2 }) }));
vi.mock('framer-motion', () => ({ motion: { div: ({ children, ...p }: React.PropsWithChildren) => <div {...p}>{children}</div> } }));

import { BIPredictiveROI } from './BIPredictiveROI';
import type { BIMetrics } from '@/features/analytics/types';

const biMetrics = {
  periodLostPieces: 10,
  periodLossRate: 12,
} as unknown as BIMetrics;

describe('BIPredictiveROI — OEE real e meta configurável (A.9.40)', () => {
  beforeEach(() => {
    thresholdsRef.value = undefined;
  });

  it('mostra o OEE real do período e a meta de oee_target configurada, não 100 menos a taxa de perda', () => {
    thresholdsRef.value = { oee_target: 90 };
    render(<BIPredictiveROI biMetrics={biMetrics} oeeData={{ hasOEEData: true, overallOEE: 72.4 }} />);
    expect(screen.getByText('72.4%')).toBeInTheDocument();
    expect(screen.getByText('90.0%')).toBeInTheDocument();
    // 100 - 12 (taxa de perda) e o antigo +2 p.p. fixo não podem aparecer.
    expect(screen.queryByText('88.0%')).not.toBeInTheDocument();
    expect(screen.queryByText('90.4%')).not.toBeInTheDocument();
  });

  it('sem meta cadastrada usa o benchmark de 85% em vez de somar 2 pontos ao OEE', () => {
    render(<BIPredictiveROI biMetrics={biMetrics} oeeData={{ hasOEEData: true, overallOEE: 70 }} />);
    expect(screen.getByText('70.0%')).toBeInTheDocument();
    expect(screen.getByText('85.0%')).toBeInTheDocument();
    expect(screen.queryByText('72.0%')).not.toBeInTheDocument();
  });

  it('sem leitura de OEE mostra "Sem leitura" em vez de inventar 100 menos a perda', () => {
    render(<BIPredictiveROI biMetrics={biMetrics} oeeData={{ hasOEEData: false, overallOEE: 0 }} />);
    expect(screen.getByText('Sem leitura')).toBeInTheDocument();
    expect(screen.queryByText('88.0%')).not.toBeInTheDocument();
  });
});