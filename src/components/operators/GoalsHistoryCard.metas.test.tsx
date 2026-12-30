import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { format, startOfMonth, endOfMonth, addMonths } from 'date-fns';
import type { OperatorGoal } from '@/features/production';

const mocks = vi.hoisted(() => ({
  updateGoal: vi.fn(),
  deleteGoal: vi.fn(),
}));

vi.mock('@/features/production', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useOperatorGoals: () => ({
      updateGoal: mocks.updateGoal,
      deleteGoal: mocks.deleteGoal,
      isUpdating: false,
      isDeleting: false,
    }),
  };
});

import { GoalsHistoryCard } from './GoalsHistoryCard';

const META_PASSADA: OperatorGoal = {
  id: 'meta-1',
  operator_id: 'op-1',
  goal_type: 'jobs_completed',
  target_value: 50,
  period_start: '2026-01-01',
  period_end: '2026-01-31',
  created_by: 'coord-1',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

// Periodo que contem hoje em qualquer data de execucao: a meta em vigor cai no
// bloco "Periodo Atual", que nao fica atras do acordeao dos periodos anteriores.
const META_ATUAL: OperatorGoal = {
  ...META_PASSADA,
  id: 'meta-atual',
  period_start: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
  period_end: format(endOfMonth(addMonths(new Date(), 1)), 'yyyy-MM-dd'),
};

const OPERADORES = [
  {
    operatorId: 'op-1',
    operatorName: 'Ana Souza',
    efficiencyScore: 90,
    totalJobsCompleted: 40,
    totalPiecesProduced: 800,
    lossRate: 3,
  },
] as unknown as React.ComponentProps<typeof GoalsHistoryCard>['operators'];

async function abrirPeriodoPassado() {
  const user = userEvent.setup();
  render(<GoalsHistoryCard goals={[META_PASSADA]} operators={OPERADORES} />);
  await user.click(screen.getByRole('button', { name: /janeiro de 2026/i }));
  return user;
}

describe('GoalsHistoryCard — editar e excluir meta (item 23)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Antes disto a tela só criava meta: cada linha do histórico mostrava o progresso
  // e nada mais, então um alvo digitado errado ficava para sempre no relatório.
  it('oferece editar e excluir em cada meta listada', async () => {
    await abrirPeriodoPassado();

    expect(
      screen.getByRole('button', { name: /editar meta de jobs concluídos de ana souza/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /excluir meta de jobs concluídos de ana souza/i })
    ).toBeInTheDocument();
  });

  // A meta do periodo em vigor e a que entra no relatorio hoje: antes disto o bloco
  // "Periodo Atual" so mostrava o progresso somado, sem linha de meta nem acao, e o
  // alvo errado so podia ser corrigido depois do periodo terminar.
  it('oferece editar e excluir na meta do período em vigor', async () => {
    render(<GoalsHistoryCard goals={[META_ATUAL]} operators={OPERADORES} />);

    expect(screen.getByText('Período Atual')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /editar meta de jobs concluídos de ana souza/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /excluir meta de jobs concluídos de ana souza/i })
    ).toBeInTheDocument();
  });

  it('salva o novo alvo pelo modal de edição', async () => {
    const user = await abrirPeriodoPassado();

    await user.click(screen.getByRole('button', { name: /editar meta de jobs concluídos de ana souza/i }));

    const campoAlvo = await screen.findByLabelText('Valor');
    await user.clear(campoAlvo);
    await user.type(campoAlvo, '60');
    await user.click(screen.getByRole('button', { name: /salvar meta/i }));

    await waitFor(() => expect(mocks.updateGoal).toHaveBeenCalled());
    expect(mocks.updateGoal.mock.calls[0][0]).toMatchObject({
      id: 'meta-1',
      target_value: 60,
      goal_type: 'jobs_completed',
      period_start: '2026-01-01',
      period_end: '2026-01-31',
    });
  });

  it('não salva a meta com data de início vazia', async () => {
    const user = await abrirPeriodoPassado();

    await user.click(screen.getByRole('button', { name: /editar meta de jobs concluídos de ana souza/i }));

    // Sem o guard, '' < period_end não barra nada: o período vazio passava.
    const campoInicio = await screen.findByLabelText('Início');
    await user.clear(campoInicio);

    expect(screen.getByRole('button', { name: /salvar meta/i })).toBeDisabled();

    const campoAlvo = screen.getByLabelText('Valor');
    await user.type(campoAlvo, '{enter}');

    expect(mocks.updateGoal).not.toHaveBeenCalled();
  });

  it('exclui a meta só depois da confirmação', async () => {
    const user = await abrirPeriodoPassado();

    await user.click(screen.getByRole('button', { name: /excluir meta de jobs concluídos de ana souza/i }));
    expect(mocks.deleteGoal).not.toHaveBeenCalled();

    await user.click(await screen.findByRole('button', { name: /^excluir$/i }));

    await waitFor(() => expect(mocks.deleteGoal).toHaveBeenCalled());
    expect(mocks.deleteGoal.mock.calls[0][0]).toBe('meta-1');
  });
});
