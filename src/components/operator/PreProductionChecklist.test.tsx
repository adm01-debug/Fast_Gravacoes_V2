import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { PreProductionChecklist } from './PreProductionChecklist';

const linhaExistente = {
  id: 'row-1',
  completed_at: null,
  material_verified: false,
  color_verified: false,
  machine_clean: false,
  tools_ready: false,
  notes: null,
};

const banco = vi.hoisted(() => ({
  leitura: { data: null as unknown },
  atualizacao: { data: { id: 'row-1', completed_at: null as string | null }, error: null as unknown },
  insercao: { data: { id: 'row-2', completed_at: null as string | null }, error: null as unknown },
  enviados: [] as Record<string, unknown>[],
  atualizados: [] as Record<string, unknown>[],
}));

vi.mock('@/integrations/supabase/client', () => {
  const from = () => {
    let escrita: 'update' | 'insert' | null = null;
    const cadeia: Record<string, unknown> = {};
    for (const metodo of ['select', 'eq', 'order', 'limit']) cadeia[metodo] = () => cadeia;
    cadeia.update = (payload: Record<string, unknown>) => {
      escrita = 'update';
      banco.atualizados.push(payload);
      return cadeia;
    };
    cadeia.insert = (payload: Record<string, unknown>) => {
      escrita = 'insert';
      banco.enviados.push(payload);
      return cadeia;
    };
    cadeia.maybeSingle = () =>
      Promise.resolve(
        escrita === 'update'
          ? banco.atualizacao
          : escrita === 'insert'
            ? banco.insercao
            : { data: banco.leitura.data, error: null }
      );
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
    banco.enviados = [];
    banco.atualizados = [];
    banco.atualizacao = { data: { id: 'row-1', completed_at: null }, error: null };
    banco.insercao = { data: { id: 'row-2', completed_at: null }, error: null };
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.warning).mockClear();
    vi.mocked(toast.error).mockClear();
  });

  it('salvar parcial grava rascunho com completed_at nulo e não libera a OS', async () => {
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    await userEvent.click(screen.getByLabelText('Material correto verificado'));
    await userEvent.click(screen.getByText('Salvar Parcial'));

    await waitFor(() => expect(banco.enviados).toHaveLength(1));
    expect(banco.enviados[0].completed_at).toBeNull();
    expect(onComplete).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalled();
  });

  it('salvar parcial numa OS que já tem rascunho atualiza a mesma linha', async () => {
    banco.leitura = { data: { ...linhaExistente, material_verified: true } };
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    await waitFor(() =>
      expect(screen.getByLabelText('Material correto verificado')).toBeChecked()
    );
    await userEvent.click(screen.getByText('Salvar Parcial'));

    await waitFor(() => expect(banco.atualizados).toHaveLength(1));
    expect(banco.enviados).toHaveLength(0);
    expect(banco.atualizados[0].completed_at).toBeNull();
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
    expect(banco.enviados[0].completed_at).toEqual(expect.any(String));
  });

  it('rascunho salvo antes volta marcado e conclui atualizando a linha existente', async () => {
    banco.leitura = { data: { ...linhaExistente, material_verified: true, color_verified: true } };
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    await waitFor(() =>
      expect(screen.getByLabelText('Material correto verificado')).toBeChecked()
    );
    expect(screen.getByLabelText('Máquina limpa e preparada')).not.toBeChecked();

    await userEvent.click(screen.getByLabelText('Máquina limpa e preparada'));
    await userEvent.click(screen.getByLabelText('Ferramentas e insumos prontos'));
    await userEvent.click(screen.getByText('Confirmar Checklist'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(banco.atualizados).toHaveLength(1);
    expect(banco.atualizados[0].completed_at).toEqual(expect.any(String));
  });

  it('checklist já concluído aparece como concluído', async () => {
    banco.leitura = { data: { ...linhaExistente, completed_at: '2026-12-09T10:00:00Z' } };
    render(<PreProductionChecklist jobId="job-1" />);

    expect(await screen.findByText('Checklist pré-produção concluído')).toBeInTheDocument();
  });
});
