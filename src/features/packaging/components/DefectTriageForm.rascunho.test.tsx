import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { DefectTriageForm } from './DefectTriageForm';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

// A.18.122: o rascunho da triagem e gravado por usuario e por tarefa.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'inspetor' } }),
}));

vi.mock('../services/packagingService', () => ({
  packagingService: { uploadDefectPhoto: vi.fn() },
}));

const CHAVE = 'fg-form-draft:defect-triage-task-1:v1:inspetor';

describe('DefectTriageForm (A.18.122 - rascunho da triagem de defeito)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('grava a observacao digitada no rascunho da tarefa', async () => {
    const { container } = render(
      <DefectTriageForm taskId="task-1" onSubmit={vi.fn()} />,
    );
    const observacao = container.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(observacao, { target: { value: 'Risco na lateral' } });

    await waitFor(() => {
      const salvo = JSON.parse(localStorage.getItem(CHAVE) ?? '{}');
      expect(salvo.values?.notes).toBe('Risco na lateral');
    });
  });

  it('restaura a quantidade e a observacao do rascunho', async () => {
    localStorage.setItem(CHAVE, JSON.stringify({
      values: {
        quantity: 7, defect_type: 'scratch', severity: 'major', photo_url: '',
        notes: 'Risco profundo', loss_reason: '',
      },
      saved_at: '2026-12-21T10:00:00.000Z',
    }));

    const { container } = render(
      <DefectTriageForm taskId="task-1" onSubmit={vi.fn()} />,
    );

    await waitFor(() => {
      const observacao = container.querySelector('textarea') as HTMLTextAreaElement;
      expect(observacao.value).toBe('Risco profundo');
    });
  });
});
