import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * F057 -- o checklist pre-producao obrigatorio nao bloqueava nada.
 *
 * "Salvar Parcial" gravava a linha com `completed_at` nulo e chamava
 * `onComplete` do mesmo jeito que "Confirmar Checklist". O modal repassava
 * para `OperatorView.handleChecklistComplete`, que puxava a OS para
 * `production` -- ou seja, a OS entrava em producao com os quatro itens
 * desmarcados, e o checklist existia so de enfeite.
 *
 * Segundo defeito, mesma causa: a leitura inicial perguntava so se existia
 * alguma linha (`select('id')`), entao depois de um rascunho a tela mostrava
 * "Checklist pre-producao concluido" em verde e o operador nunca conseguia
 * terminar o que comecou.
 */

const mockMaybeSingle = vi.fn();
const mockSingle = vi.fn();
const mockUpdate = vi.fn();
const mockInsert = vi.fn();

function chain(terminal: () => Promise<unknown>) {
  const b: Record<string, unknown> = {};
  ['select', 'eq', 'order', 'limit', 'update', 'insert'].forEach((m) => {
    b[m] = vi.fn(() => b);
  });
  (b as Record<string, unknown>).select = vi.fn(() => b);
  (b as Record<string, unknown>).maybeSingle = () => terminal();
  (b as Record<string, unknown>).single = () => terminal();
  return b;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => {
      const c = chain(() => mockSingle());
      (c as Record<string, unknown>).maybeSingle = () => mockMaybeSingle();
      (c as Record<string, unknown>).update = vi.fn(() => {
        mockUpdate();
        return c;
      });
      (c as Record<string, unknown>).insert = vi.fn(() => {
        mockInsert();
        return c;
      });
      return c;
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
  mockSingle.mockResolvedValue({ data: linha({ completed_at: '2026-12-09T12:00:00Z' }), error: null });
});

describe('checklist pre-producao: rascunho nao libera a OS', () => {
  it('sem nada marcado o botao salva progresso e NAO chama onComplete', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="j1" onComplete={onComplete} />);
    await waitFor(() => expect(screen.getByRole('button')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: /Salvar Parcial/i }));

    await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
    expect(onComplete).not.toHaveBeenCalled();
    expect(mockToastSuccess).toHaveBeenCalledWith(expect.stringMatching(/Progresso salvo/i));
  });

  it('rascunho grava completed_at nulo e avisa que a OS segue aguardando', async () => {
    const user = userEvent.setup();
    render(<PreProductionChecklist jobId="j1" onComplete={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole('button')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: /Salvar Parcial/i }));

    await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
    expect(mockToastSuccess).toHaveBeenCalledWith(expect.stringMatching(/aguardando o checklist completo/i));
  });

  it('com os quatro itens marcados chama onComplete (OS liberada)', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="j1" onComplete={onComplete} />);
    await waitFor(() => expect(screen.getByLabelText('Material correto verificado')).toBeTruthy());

    await marcarTodos(user);
    await user.click(screen.getByRole('button', { name: /Confirmar Checklist/i }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
  });

  it('rascunho ja salvo volta como pendente e nao como concluido', async () => {
    const user = userEvent.setup();
    mockMaybeSingle.mockResolvedValue({
      data: linha({ material_verified: true, notes: 'faltou a arte' }),
      error: null,
    });
    render(<PreProductionChecklist jobId="j1" onComplete={vi.fn()} />);

    await waitFor(() => expect(screen.getByText('Rascunho salvo')).toBeTruthy());
    expect(screen.queryByText('Checklist pré-produção concluído')).toBeNull();
    // retoma o que ja estava marcado
    expect(screen.getByLabelText('Material correto verificado')).toHaveAttribute('data-state', 'checked');
    // concluir um rascunho atualiza a mesma linha em vez de criar a segunda
    await user.click(screen.getByRole('button', { name: /Salvar Parcial/i }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('linha concluida mostra o selo verde e nao oferece novo salvamento', async () => {
    mockMaybeSingle.mockResolvedValue({ data: linha({ completed_at: '2026-12-09T12:00:00Z' }), error: null });
    render(<PreProductionChecklist jobId="j1" onComplete={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('Checklist pré-produção concluído')).toBeTruthy());
    expect(screen.queryByRole('button')).toBeNull();
  });
});
