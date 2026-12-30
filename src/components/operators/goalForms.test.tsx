import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CreateGoalModal } from './CreateGoalModal';
import { EditGoalModal } from './EditGoalModal';

const { createGoal, updateGoal } = vi.hoisted(() => ({ createGoal: vi.fn(), updateGoal: vi.fn() }));

vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyForm: () => {} }));
vi.mock('@/features/production', () => ({
  useOperatorGoals: () => ({
    createGoal,
    updateGoal,
    isCreating: false,
    isUpdating: false,
    getCurrentMonthPeriod: () => ({ start: '2026-12-01', end: '2026-12-31' }),
  }),
  useOperators: () => ({ data: [] }),
  GOAL_TYPE_LABELS: { efficiency: 'Eficiência (%)' },
  GOAL_TYPE_ICONS: { efficiency: 'gauge' },
}));

const periodo = 'O fim do período não pode ser antes do início.';

describe('formulários de meta do operador - validação', () => {
  beforeAll(() => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });
  beforeEach(() => {
    createGoal.mockClear();
    updateGoal.mockClear();
  });

  it('cria a meta com o mesmo corpo de antes', async () => {
    render(<CreateGoalModal open onOpenChange={vi.fn()} defaultOperatorId="op-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Criar Meta' }));

    await waitFor(() => expect(createGoal).toHaveBeenCalledTimes(1));
    expect(createGoal.mock.calls[0][0]).toEqual({
      operator_id: 'op-1',
      goal_type: 'efficiency',
      target_value: 80,
      period_start: '2026-12-01',
      period_end: '2026-12-31',
    });
  });

  it('não cria meta com o fim antes do início e mostra o motivo', async () => {
    render(<CreateGoalModal open onOpenChange={vi.fn()} defaultOperatorId="op-1" />);

    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '2026-11-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar Meta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(periodo);
    expect(createGoal).not.toHaveBeenCalled();
  });

  it.each([
    ['Início', 'Informe o início do período.'],
    ['Fim', 'Informe o fim do período.'],
  ])('campo %s vazio avisa em português e não grava; preenchido, o aviso sai', async (campo, aviso) => {
    render(<CreateGoalModal open onOpenChange={vi.fn()} defaultOperatorId="op-1" />);
    const data = screen.getByLabelText(campo);

    fireEvent.change(data, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar Meta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(aviso);
    expect(createGoal).not.toHaveBeenCalled();

    fireEvent.change(data, { target: { value: campo === 'Fim' ? '2026-12-31' : '2026-12-01' } });
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('não salva a edição com o fim antes do início', async () => {
    const meta = {
      id: 'meta-1',
      goal_type: 'efficiency',
      target_value: 80,
      period_start: '2026-12-01',
      period_end: '2026-12-31',
    } as unknown as Parameters<typeof EditGoalModal>[0]['goal'];
    render(<EditGoalModal open onOpenChange={vi.fn()} goal={meta} />);

    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '2026-11-01' } });
    fireEvent.submit(screen.getByLabelText('Fim').closest('form')!);
    await new Promise((r) => setTimeout(r, 0));

    expect(screen.getByText(periodo)).toBeInTheDocument();
    expect(updateGoal).not.toHaveBeenCalled();
  });
});
