import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { PreProductionChecklist } from './PreProductionChecklist';

const linhaExistente = {
  id: 'row-1',
  completed_at: null as string | null,
  material_verified: false,
  color_verified: false,
  machine_clean: false,
  tools_ready: false,
  notes: null,
};

const banco = vi.hoisted(() => ({
  leitura: { data: null as unknown },
  respostaUpsert: { error: null as unknown },
  gravados: [] as Record<string, unknown>[],
  opcoes: [] as Record<string, unknown>[],
}));

vi.mock('@/integrations/supabase/client', () => {
  const from = () => {
    const cadeia: Record<string, unknown> = {};
    for (const metodo of ['select', 'eq', 'order', 'limit']) cadeia[metodo] = () => cadeia;
    cadeia.upsert = (payload: Record<string, unknown>, opcoes: Record<string, unknown>) => {
      banco.gravados.push(payload);
      banco.opcoes.push(opcoes);
      return Promise.resolve(banco.respostaUpsert);
    };
    cadeia.maybeSingle = () => Promise.resolve({ data: banco.leitura.data, error: null });
    return cadeia;
  };
  return { supabase: { from } };
});

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'u-1' }, profile: { full_name: 'Ana' } }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

describe('PreProductionChecklist', () => {
  beforeEach(() => {
    banco.leitura = { data: null };
    banco.gravados = [];
    banco.opcoes = [];
    banco.respostaUpsert = { error: null };
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.warning).mockClear();
    vi.mocked(toast.error).mockClear();
  });

  it('salvar rascunho grava completed_at nulo e não libera a OS', async () => {
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    await userEvent.click(screen.getByLabelText('Material correto verificado'));
    await userEvent.click(screen.getByText('Salvar Rascunho'));

    await waitFor(() => expect(banco.gravados).toHaveLength(1));
    expect(banco.gravados[0].completed_at).toBeNull();
    expect(banco.opcoes[0]).toEqual({ onConflict: 'job_id' });
    expect(onComplete).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalled();
  });

  it('rascunho já gravado volta marcado e é atualizado na mesma linha', async () => {
    banco.leitura = { data: { ...linhaExistente, material_verified: true, notes: 'lote 12' } };
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    await waitFor(() =>
      expect(screen.getByLabelText('Material correto verificado')).toBeChecked()
    );
    expect(screen.getByLabelText('Máquina limpa e preparada')).not.toBeChecked();
    expect(screen.getByDisplayValue('lote 12')).toBeInTheDocument();

    await userEvent.click(screen.getByText('Salvar Rascunho'));

    await waitFor(() => expect(banco.gravados).toHaveLength(1));
    expect(banco.gravados[0]).toEqual(
      expect.objectContaining({ job_id: 'job-1', material_verified: true, notes: 'lote 12', completed_at: null })
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('confirmar checklist com todos os itens libera a OS para produção', async () => {
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    for (const rotulo of [
      'Material correto verificado',
      'Cor/gravura verificada',
      'Máquina limpa e preparada',
      'Ferramentas e insumos prontos',
    ]) {
      await userEvent.click(screen.getByLabelText(rotulo));
    }
    await userEvent.click(screen.getByText('Confirmar Checklist'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(banco.gravados[0].completed_at).toEqual(expect.any(String));
  });

  it('conclui o rascunho salvo antes na mesma linha em vez de criar outra', async () => {
    banco.leitura = { data: { ...linhaExistente, material_verified: true, color_verified: true } };
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    await waitFor(() =>
      expect(screen.getByLabelText('Material correto verificado')).toBeChecked()
    );

    await userEvent.click(screen.getByLabelText('Máquina limpa e preparada'));
    await userEvent.click(screen.getByLabelText('Ferramentas e insumos prontos'));
    await userEvent.click(screen.getByText('Confirmar Checklist'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(banco.gravados).toHaveLength(1);
    expect(banco.opcoes[0]).toEqual({ onConflict: 'job_id' });
    expect(banco.gravados[0].completed_at).toEqual(expect.any(String));
  });

  it('checklist já concluído aparece como concluído e não pede os itens de novo', async () => {
    banco.leitura = { data: { ...linhaExistente, completed_at: '2026-12-09T10:00:00Z' } };
    render(<PreProductionChecklist jobId="job-1" />);

    await waitFor(() =>
      expect(screen.getByText('Checklist pre-producao concluido')).toBeInTheDocument()
    );
    expect(screen.queryByLabelText('Material correto verificado')).not.toBeInTheDocument();
  });

  it('erro do banco não libera a OS e avisa o operador', async () => {
    banco.respostaUpsert = { error: { message: 'boom' } };
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    for (const rotulo of [
      'Material correto verificado',
      'Cor/gravura verificada',
      'Máquina limpa e preparada',
      'Ferramentas e insumos prontos',
    ]) {
      await userEvent.click(screen.getByLabelText(rotulo));
    }
    await userEvent.click(screen.getByText('Confirmar Checklist'));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(onComplete).not.toHaveBeenCalled();
  });
});
