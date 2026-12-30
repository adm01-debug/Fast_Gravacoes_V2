import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { dirtySpy, updateGoalMock } = vi.hoisted(() => ({
  dirtySpy: vi.fn(),
  updateGoalMock: vi.fn(),
}));

vi.mock('@/contexts/DirtyFormContext', () => ({
  // Guarda capturado: o teste chama o descarte como o dialogo da aplicacao faria.
  useDirtyForm: (dirty: boolean, onDiscard?: () => void) => {
    dirtySpy(dirty, onDiscard);
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, d?: string) => d ?? k, i18n: { language: 'pt-BR' } }),
}));

vi.mock('@/features/production', () => ({
  useOperatorGoals: () => ({ updateGoal: updateGoalMock, isUpdating: false }),
  GOAL_TYPE_LABELS: { efficiency: 'Eficiência', production: 'Produção' },
}));

import { EditGoalModal } from './EditGoalModal';

const meta = {
  id: 'meta-1',
  goal_type: 'efficiency',
  target_value: 80,
  period_start: '2026-12-01',
  period_end: '2026-12-31',
} as unknown as Parameters<typeof EditGoalModal>[0]['goal'];

describe('EditGoalModal - guarda de saida (A.18.43)', () => {
  beforeEach(() => {
    dirtySpy.mockClear();
    updateGoalMock.mockClear();
  });

  it('so avisa o guarda de saida depois que o operador muda o alvo da meta', async () => {
    const user = userEvent.setup();
    render(<EditGoalModal open onOpenChange={vi.fn()} goal={meta} />);

    const alvo = screen.getByLabelText(/Valor/i);
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);

    await user.clear(alvo);
    await user.type(alvo, '95');
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(true);

    const descartar = dirtySpy.mock.calls.at(-1)?.[1] as () => void;
    act(() => descartar());

    expect((alvo as HTMLInputElement).value).toBe('80');
    expect(dirtySpy.mock.calls.at(-1)?.[0]).toBe(false);
  });
});
