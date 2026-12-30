import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const configState = { isLoading: true };

vi.mock('@/features/jobs', () => ({
  useBufferStatus: () => ({
    isLoading: false,
    bufferByTechnique: [
      {
        technique: { id: 't1', name: 'Serigrafia' },
        readyCount: 1,
        queueCount: 0,
        isHealthy: true,
        isCritical: false,
        isWarning: false,
      },
    ],
  }),
  useAutoBufferPromotion: () => ({
    triggerPromotion: vi.fn(),
    promoteForTechnique: vi.fn(),
    isPromoting: false,
    bufferTarget: 3,
    isLoadingConfig: configState.isLoading,
  }),
}));

import { BufferStatusWidget } from './BufferStatusWidget';

describe('BufferStatusWidget — alvo da configuracao (A.2.6)', () => {
  it('nao mostra alvo enquanto a configuracao nao chega', () => {
    configState.isLoading = true;
    const { container } = render(<BufferStatusWidget />);
    expect(screen.queryByText(/Prontos:/)).not.toBeInTheDocument();
    // o alvo padrao (3) nao pode aparecer antes da config real
    expect(container.textContent).not.toContain('/3');
  });

  it('mostra o alvo configurado depois que a configuracao chega', () => {
    configState.isLoading = false;
    render(<BufferStatusWidget />);
    expect(screen.getByText(/Prontos:/)).toBeInTheDocument();
  });
});
