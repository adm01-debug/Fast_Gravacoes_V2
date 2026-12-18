import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const deleteGoal = vi.fn();
const updateGoal = vi.fn();

const GOAL = {
  id: 'goal-1',
  operator_id: 'op-1',
  goal_type: 'efficiency' as const,
  target_value: 80,
  period_start: '2026-12-01',
  period_end: '2026-12-31',
  created_by: 'coord-1',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const estado = {
  papel: 'coordinator' as string | null,
  comEstatisticas: true,
};

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ role: estado.papel, user: { id: 'coord-1' } }),
}));

vi.mock('@/features/production', () => ({
  GOAL_TYPE_LABELS: {
    efficiency: 'Eficiência (%)',
    jobs_completed: 'Jobs Concluídos',
    pieces_produced: 'Peças Produzidas',
    loss_rate: 'Taxa de Perda (%)',
  },
  calculateGoalProgress: (goal: typeof GOAL, currentValue: number) => ({
    ...goal,
    current_value: currentValue,
    progress_percentage: 50,
    is_achieved: false,
  }),
  useOperatorGoals: () => ({
    getGoalsByOperator: () => [GOAL],
    deleteGoal,
    updateGoal,
    isDeleting: false,
    isUpdating: false,
    isLoading: false,
  }),
  useOperatorEvolution: () => ({
    evolutionData: estado.comEstatisticas
      ? [{
          operatorId: 'op-1',
          dailyData: [{ jobsCompleted: 3, efficiencyScore: 70, piecesProduced: 100, piecesLost: 5 }],
        }]
      : [],
    isLoading: false,
  }),
}));

import { OperatorGoalsTab } from './OperatorGoalsTab';

describe('OperatorGoalsTab — corrigir e remover meta', () => {
  beforeEach(() => {
    deleteGoal.mockReset();
    updateGoal.mockReset();
    estado.papel = 'coordinator';
    estado.comEstatisticas = true;
  });

  // Antes disso a aba era somente leitura: meta com numero errado ficava para
  // sempre na produtividade do operador.
  it('coordenador vê o lápis e a lixeira em cada meta', () => {
    render(<OperatorGoalsTab operatorId="op-1" />);

    expect(screen.getByRole('button', { name: /editar meta de eficiência/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /remover meta de eficiência/i })).toBeInTheDocument();
  });

  it('remover pede confirmação antes de apagar', () => {
    render(<OperatorGoalsTab operatorId="op-1" />);

    fireEvent.click(screen.getByRole('button', { name: /remover meta de eficiência/i }));

    expect(screen.getByText('Remover meta')).toBeInTheDocument();
    expect(deleteGoal).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    expect(deleteGoal).toHaveBeenCalledTimes(1);
    expect(deleteGoal.mock.calls[0][0]).toBe('goal-1');
  });

  it('cancelar a confirmação não apaga nada', () => {
    render(<OperatorGoalsTab operatorId="op-1" />);

    fireEvent.click(screen.getByRole('button', { name: /remover meta de eficiência/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(deleteGoal).not.toHaveBeenCalled();
  });

  it('o lápis abre o formulário de correção da meta', () => {
    render(<OperatorGoalsTab operatorId="op-1" />);

    fireEvent.click(screen.getByRole('button', { name: /editar meta de eficiência/i }));

    expect(screen.getByText('Editar Meta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /salvar meta/i })).toBeInTheDocument();
  });

  // app_private.has_role(uid,'coordinator') e estrita: quem nao e coordenador
  // nao pode nem clicar, senao o banco recusaria calado.
  it.each(['operator', 'manager', 'admin', null])('papel %s não vê ação de escrita', (papel) => {
    estado.papel = papel;
    render(<OperatorGoalsTab operatorId="op-1" />);

    expect(screen.queryByRole('button', { name: /editar meta de/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remover meta de/i })).toBeNull();
  });

  // Operador sem produção no período ainda tem a meta errada lançada; se a aba
  // dissesse "nenhuma meta ativa", não haveria como corrigi-la.
  it('mostra a meta mesmo sem produção no período', () => {
    estado.comEstatisticas = false;
    render(<OperatorGoalsTab operatorId="op-1" />);

    expect(screen.queryByText('Nenhuma meta ativa')).toBeNull();
    expect(screen.getByRole('button', { name: /remover meta de eficiência/i })).toBeInTheDocument();
  });
});
