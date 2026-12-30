import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

const chamadas: string[] = [];

vi.mock('@/hooks/useSmartDelayAlerts', () => ({ useSmartDelayAlerts: () => { chamadas.push('delay'); } }));
vi.mock('@/hooks/useTechniqueCapacityAlerts', () => ({ useTechniqueCapacityAlerts: () => { chamadas.push('capacidade'); } }));
vi.mock('@/features/jobs', () => ({ usePriorityEscalation: () => { chamadas.push('escalonamento'); } }));

import { SmartAlertsWatcher } from './SmartAlertsWatcher';

describe('SmartAlertsWatcher', () => {
  it('liga os três detectores de alerta sem renderizar nada', () => {
    chamadas.length = 0;
    const { container } = render(<SmartAlertsWatcher />);
    expect(chamadas.sort()).toEqual(['capacidade', 'delay', 'escalonamento']);
    expect(container).toBeEmptyDOMElement();
  });
});
