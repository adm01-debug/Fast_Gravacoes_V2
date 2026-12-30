import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BalancingTab } from './BalancingTab';

const machineLoads = [
  {
    machine: { id: 'machine-a', name: 'Laser 01' },
    occupancyRate: 92,
    jobCount: 4,
    scheduledMinutes: 320,
  },
];

const suggestions = [
  {
    currentMachineName: 'Laser 01',
    suggestedMachineName: 'Laser 02',
    orderNumber: 'OS-123',
  },
];

describe('BalancingTab', () => {
  it('mostra a sugestao de transferencia sem oferecer um botao que nao aplica nada', () => {
    render(<BalancingTab machineLoads={machineLoads} suggestions={suggestions} />);

    expect(screen.getByText('OS-123')).toBeTruthy();
    expect(screen.getByText('Laser 02')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
