import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// A.2.6: o cartao de Buffer mostrava "Prontos: 1/3" antes de a configuracao
// (buffer_size) responder, exibindo o alvo padrao como se fosse o configurado.
const mocks = vi.hoisted(() => ({
  isLoadingConfig: false,
}));

vi.mock('@/features/jobs', () => ({
  useBufferStatus: () => ({
    isLoading: false,
    bufferByTechnique: [
      {
        technique: { id: 't1', name: 'Laser', color: '#fff' },
        readyCount: 1,
        queueCount: 4,
        isHealthy: false,
        isCritical: false,
        isWarning: true,
      },
    ],
  }),
  useAutoBufferPromotion: () => ({
    triggerPromotion: vi.fn(),
    promoteForTechnique: vi.fn(),
    isPromoting: false,
    bufferTarget: 7,
    isLoadingConfig: mocks.isLoadingConfig,
  }),
}));

vi.mock('@/hooks/use-overflowing', () => ({
  useOverflowing: () => ({ ref: { current: null }, overflowing: false }),
}));

import { BufferStatusWidget } from './BufferStatusWidget';

describe('BufferStatusWidget — alvo da configuracao (A.2.6)', () => {
  beforeEach(() => {
    mocks.isLoadingConfig = false;
  });

  it('mostra o alvo configurado quando a configuracao ja chegou', () => {
    render(<BufferStatusWidget />);
    expect(screen.getByText('Prontos:')).toBeInTheDocument();
    expect(screen.getByText('1/7')).toBeInTheDocument();
  });

  it('nao exibe alvo falso enquanto a configuracao esta carregando', () => {
    mocks.isLoadingConfig = true;
    render(<BufferStatusWidget />);
    expect(screen.queryByText('Prontos:')).not.toBeInTheDocument();
    expect(screen.queryByText('1/7')).not.toBeInTheDocument();
    expect(screen.queryByText('1/3')).not.toBeInTheDocument();
  });
});
