import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const estado = vi.hoisted(() => ({
  bufferLoading: false,
  configLoading: false,
  bufferTarget: 5,
}));

vi.mock('@/features/jobs', () => ({
  useBufferStatus: () => ({
    isLoading: estado.bufferLoading,
    bufferByTechnique: [
      {
        technique: { id: 't1', name: 'Sublimação', color: '#f00' },
        readyCount: 2,
        queueCount: 4,
        isHealthy: false,
        isWarning: true,
        isCritical: false,
      },
    ],
  }),
  useAutoBufferPromotion: () => ({
    triggerPromotion: vi.fn(),
    promoteForTechnique: vi.fn(),
    isPromoting: false,
    bufferTarget: estado.bufferTarget,
    isLoadingConfig: estado.configLoading,
  }),
}));
vi.mock('@/hooks/use-overflowing', () => ({
  useOverflowing: () => ({ ref: { current: null }, overflowing: false }),
}));

import { BufferStatusWidget } from './BufferStatusWidget';

describe('BufferStatusWidget (A.2.6)', () => {
  beforeEach(() => {
    estado.bufferLoading = false;
    estado.configLoading = false;
    estado.bufferTarget = 5;
  });

  it('mostra esqueleto enquanto a configuracao define o alvo', () => {
    estado.configLoading = true;
    const { container } = render(<BufferStatusWidget />);
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Prontos:/)).toBeNull();
  });

  it('usa o alvo da configuracao quando carregado', () => {
    render(<BufferStatusWidget />);
    expect(screen.getByText(/2\/5/)).toBeInTheDocument();
  });
});
