import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => {
      const { initial: _i, animate: _a, transition: _t, ...rest } = props;
      return <div {...(rest as React.HTMLAttributes<HTMLDivElement>)}>{children}</div>;
    },
  },
}));

const config: { value?: Record<string, unknown> } = { value: {} };
vi.mock('@/features/admin', () => ({
  useBusinessConfig: () => ({ getConfig: (chave: string, padrao?: unknown) => (chave === 'kpi_thresholds' ? config.value : padrao) }),
}));
vi.mock('@/hooks/useABCCosts', () => ({ useABCCosts: () => ({ averageUnitCost: 2 }) }));

import { BIPredictiveROI } from './BIPredictiveROI';

const biMetrics = {
  totalJobs: 1,
  completedJobs: 1,
  delayedJobs: 0,
  periodCompletedPieces: 100,
  periodLostPieces: 10,
  periodLossRate: 9,
} as never;

describe('BIPredictiveROI — A.9.40', () => {
  beforeEach(() => {
    config.value = {};
  });

  it('usa o OEE medido e a meta salva em business_config, não 100 − perda', () => {
    config.value = { oee_target: 88 };
    render(<BIPredictiveROI biMetrics={biMetrics} oeeMedido={73.5} />);

    // 100 − 9% de perda daria 91%; o medido é 73,5%.
    expect(screen.getByText('73.5%')).toBeTruthy();
    expect(screen.getByText('88.0%')).toBeTruthy();
    expect(screen.queryByText('91.0%')).toBeNull();
    expect(screen.queryByText('93.0%')).toBeNull();
    expect(screen.getByText(/Meta de 88\.0% /)).toBeTruthy();
  });

  it('sem meta salva usa 85% como reserva e informa quando o OEE já a supera', () => {
    render(<BIPredictiveROI biMetrics={biMetrics} oeeMedido={90} />);

    expect(screen.getByText('90.0%')).toBeTruthy();
    // Sem meta salva o alvo cai em World Class (85%); como o OEE medido já
    // supera, a meta apresentada e o teto de 1 ponto (91%), nunca abaixo.
    expect(screen.getByText('91.0%')).toBeTruthy();
    expect(screen.getByText(/Meta de 85\.0%/)).toBeTruthy();
  });

  it('sem OEE medido não inventa número de OEE', () => {
    render(<BIPredictiveROI biMetrics={biMetrics} />);

    expect(screen.getByText('sem OEE no período')).toBeTruthy();
    expect(screen.queryByText('91.0%')).toBeNull();
  });
});