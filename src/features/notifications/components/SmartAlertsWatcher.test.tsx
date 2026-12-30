import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { SmartAlertsWatcher } from './SmartAlertsWatcher';

// A.10.33: o watcher e o ponto de montagem dos tres alertas inteligentes.
const { atraso, escalonamento, capacidade } = vi.hoisted(() => ({
  atraso: vi.fn(),
  escalonamento: vi.fn(),
  capacidade: vi.fn(),
}));
vi.mock('@/hooks/useSmartDelayAlerts', () => ({ useSmartDelayAlerts: atraso }));
vi.mock('@/features/jobs', () => ({ usePriorityEscalation: escalonamento }));
vi.mock('@/hooks/useTechniqueCapacityAlerts', () => ({ useTechniqueCapacityAlerts: capacidade }));

describe('SmartAlertsWatcher (A.10.33)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('liga os tres alertas ao montar e nao renderiza nada', () => {
    const { container } = render(<SmartAlertsWatcher />);
    expect(atraso).toHaveBeenCalledTimes(1);
    expect(escalonamento).toHaveBeenCalledTimes(1);
    expect(capacidade).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });
});
