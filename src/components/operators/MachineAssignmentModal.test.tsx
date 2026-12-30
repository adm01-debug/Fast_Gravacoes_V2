import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const hookMock = vi.fn();

vi.mock('@/features/production', () => ({
  useOperatorMachines: () => hookMock(),
}));

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({
    machines: [{ id: 'm1', name: 'Laser-01', code: 'L1', technique_id: 't1' }],
    techniques: [{ id: 't1', name: 'Laser', color: '#fff' }],
    isLoading: false,
  }),
}));

import { MachineAssignmentModal } from './MachineAssignmentModal';

const operador = { user_id: 'op-1', full_name: 'Ana' } as never;

function hook(canManageMachines: boolean) {
  return {
    assignments: [{ id: 'om1', operator_id: 'op-1', machine_id: 'm1', assigned_at: '2026-01-01', assigned_by: null }],
    assignMachine: { mutateAsync: vi.fn() },
    unassignMachine: { mutateAsync: vi.fn() },
    canManageMachines,
    isLoading: false,
  };
}

describe('MachineAssignmentModal — salvar alocacao por papel', () => {
  it('coordenador pode salvar a alocacao', () => {
    hookMock.mockReturnValue(hook(true));
    render(<MachineAssignmentModal operator={operador} open onOpenChange={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Salvar' })).not.toBeDisabled();
  });

  it('gestor nao pode salvar e ve o aviso de papel', () => {
    hookMock.mockReturnValue(hook(false));
    render(<MachineAssignmentModal operator={operador} open onOpenChange={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    expect(screen.getByText(/Somente coordenadores podem alterar a alocação de máquinas/)).toBeInTheDocument();
  });
});
