import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * F057 -- o checklist pre-producao obrigatorio nao bloqueava nada.
 *
 * "Salvar Parcial" gravava a linha com `completed_at` nulo e chamava
 * `onComplete` do mesmo jeito que "Confirmar Checklist": a OS entrava em
 * producao com os quatro itens desmarcados. Segundo defeito, mesma causa: a
 * leitura inicial so perguntava se existia alguma linha, entao depois de um
 * rascunho a tela mostrava "concluido" e o operador nunca terminava.
 *
 * A gravacao e um upsert por job_id (indice unico uq_pre_production_checklists_job):
 * concluir um rascunho atualiza a mesma linha.
 */

const mockMaybeSingle = vi.fn();
const mockUpsert = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => {
      const b: Record<string, unknown> = {};
      b.select = vi.fn(() => b);
      b.eq = vi.fn(() => b);
      b.maybeSingle = () => mockMaybeSingle();
      b.upsert = (payload: unknown, opts: unknown) => mockUpsert(payload, opts);
      return b;
    }),
  },
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'u1' }, profile: { full_name: 'Ana' } }),
}));

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
vi.mock('sonner', () => ({
  toast: { success: (m: string) => mockToastSuccess(m), error: (m: string) => mockToastError(m) },
}));

import { PreProductionChecklist } from '@/components/operator/PreProductionChecklist';

const linha = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  completed_at: null,
  material_verified: false,
  color_verified: false,
  machine_clean: false,
  tools_ready: false,
  notes: null,
  ...over,
});

const marcarTodos = async (user: ReturnType<typeof userEvent.setup>) => {
  for (const label of [
    'Material correto verificado',
    'Cor/gravura verificada',
    'Máquina limpa e preparada',
    'Ferramentas e insumos prontos',
  ]) {
    await user.click(screen.getByLabelText(label));
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  mockMaybeSingle.mockResolvedValue({ data: null, error: null });
  mockUpsert.mockResolvedValue({ error: null });
});

describe('checklist pre-producao: rascunho nao libera a OS', () => {
  it('sem nada marcado o botao salva rascunho e NAO chama onComplete', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="j1" onComplete={onComplete} />);
    await waitFor(() => expect(mockMaybeSingle).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /Salvar Rascunho/i }));

    await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
    const [payload, opts] = mockUpsert.mock.calls[0];
    expect(payload).toMatchObject({ job_id: 'j1', completed_at: null });
    expect(opts).toEqual({ onConflict: 'job_id' });
    expect(onComplete).not.toHaveBeenCalled();
    expect(mockToastSuccess).toHaveBeenCalledWith(expect.stringMatching(/Rascunho salvo/i));
  });

  it('com os quatro itens marcados grava completed_at e chama onComplete', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="j1" onComplete={onComplete} />);
    await waitFor(() => expect(mockMaybeSingle).toHaveBeenCalled());

    await marcarTodos(user);
    await user.click(screen.getByRole('button', { name: /Confirmar Checklist/i }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(mockUpsert.mock.calls[0][0].completed_at).toEqual(expect.any(String));
  });

  it('erro na gravacao avisa e nao libera a OS', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    mockUpsert.mockResolvedValue({ error: new Error('falhou') });
    render(<PreProductionChecklist jobId="j1" onComplete={onComplete} />);
    await waitFor(() => expect(mockMaybeSingle).toHaveBeenCalled());

    await marcarTodos(user);
    await user.click(screen.getByRole('button', { name: /Confirmar Checklist/i }));

    await waitFor(() => expect(mockToastError).toHaveBeenCalled());
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('rascunho ja salvo volta pendente, com os itens que estavam marcados', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: linha({ material_verified: true, notes: 'faltou a arte' }),
      error: null,
    });
    render(<PreProductionChecklist jobId="j1" onComplete={vi.fn()} />);

    await waitFor(() =>
      expect(screen.getByLabelText('Material correto verificado')).toHaveAttribute('data-state', 'checked'),
    );
    expect(screen.queryByText(/Checklist pre-producao concluido/i)).toBeNull();
    expect(screen.getByLabelText('Cor/gravura verificada')).toHaveAttribute('data-state', 'unchecked');
    expect(screen.getByDisplayValue('faltou a arte')).toBeTruthy();
  });

  it('linha concluida mostra o selo verde e nao oferece novo salvamento', async () => {
    mockMaybeSingle.mockResolvedValue({ data: linha({ completed_at: '2026-12-09T12:00:00Z' }), error: null });
    render(<PreProductionChecklist jobId="j1" onComplete={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/Checklist pre-producao concluido/i)).toBeTruthy());
    expect(screen.queryByRole('button')).toBeNull();
  });
});
