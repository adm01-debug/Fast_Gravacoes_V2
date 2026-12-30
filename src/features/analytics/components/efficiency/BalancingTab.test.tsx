import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BalancingTab } from './BalancingTab';

// N38 / D12: a aba mostrava a sugestao ("Laser 01 -> Laser 02") e nao oferecia
// nenhum caminho para executa-la fora do Kanban. O contrato agora exige um botao
// que chame exatamente a mesma mutation do Kanban, com o mesmo sugestao.
const applySuggestion = vi.fn(() => Promise.resolve({ success: true }));

vi.mock('../../hooks/useLoadBalancingWithActions', () => ({
  useLoadBalancingWithActions: () => ({
    applySuggestion,
    isApplying: false,
  }),
}));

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
    jobId: 'job-1',
    orderNumber: 'OS-123',
    client: 'Cliente X',
    currentMachineId: 'machine-a',
    currentMachineName: 'Laser 01',
    suggestedMachineId: 'machine-b',
    suggestedMachineName: 'Laser 02',
    currentLoad: 92,
    suggestedLoad: 21,
    loadDifference: 71,
  },
];

describe('BalancingTab', () => {
  beforeEach(() => {
    applySuggestion.mockClear();
  });

  it('mostra a sugestao de transferencia com a maquina de origem e destino', () => {
    render(<BalancingTab machineLoads={machineLoads} suggestions={suggestions} />);

    expect(screen.getByText('OS-123')).toBeTruthy();
    // aparece na lista de ocupacao e como origem da sugestao
    expect(screen.getAllByText('Laser 01').length).toBe(2);
    expect(screen.getByText('Laser 02')).toBeTruthy();
  });

  it('executa a sugestao ao clicar, movendo a OS para a maquina sugerida', () => {
    render(<BalancingTab machineLoads={machineLoads} suggestions={suggestions} />);

    fireEvent.click(screen.getByRole('button', { name: /mover para laser 02/i }));

    expect(applySuggestion).toHaveBeenCalledTimes(1);
    expect(applySuggestion).toHaveBeenCalledWith(suggestions[0]);
  });
});
