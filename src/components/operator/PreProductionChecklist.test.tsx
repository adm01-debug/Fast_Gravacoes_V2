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
  leitura: { data: null as unknown, error: null as unknown },
  upserts: [] as { payload: Record<string, unknown>; opcoes: unknown }[],
  erroUpsert: null as unknown,
}));

vi.mock('@/integrations/supabase/client', () => {
  const from = () => {
    const cadeia: Record<string, unknown> = {};
    for (const metodo of ['select', 'eq', 'order', 'limit']) cadeia[metodo] = () => cadeia;
    cadeia.upsert = (payload: Record<string, unknown>, opcoes: unknown) => {
      banco.upserts.push({ payload, opcoes });
      return Promise.resolve({ error: banco.erroUpsert });
    };
    cadeia.maybeSingle = () => Promise.resolve(banco.leitura);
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
    banco.leitura = { data: null, error: null };
    banco.upserts = [];
    banco.erroUpsert = null;
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
  });

  it('rascunho grava completed_at nulo, nao libera a OS e avisa que e so progresso', async () => {
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    await userEvent.click(await screen.findByLabelText('Material correto verificado'));
    await userEvent.click(screen.getByText('Salvar Rascunho'));

    await waitFor(() => expect(banco.upserts).toHaveLength(1));
    expect(banco.upserts[0].payload.completed_at).toBeNull();
    expect(banco.upserts[0].payload.job_id).toBe('job-1');
    expect(onComplete).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(
      'Rascunho salvo. Marque os itens para liberar a producao.'
    );
  });

  it('confirmar com os quatro itens grava completed_at e libera a OS', async () => {
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    for (const rotulo of [
      'Material correto verificado',
      'Cor/gravura verificada',
      'Máquina limpa e preparada',
      'Ferramentas e insumos prontos',
    ]) {
      await userEvent.click(await screen.findByLabelText(rotulo));
    }
    await userEvent.click(screen.getByText('Confirmar Checklist'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(banco.upserts).toHaveLength(1);
    expect(banco.upserts[0].payload.completed_at).toEqual(expect.any(String));
    expect(toast.success).toHaveBeenCalledWith('Checklist concluido. Producao liberada.');
  });

  it('rascunho ja gravado volta com os itens marcados', async () => {
    banco.leitura = { data: { ...linhaExistente, material_verified: true, color_verified: true }, error: null };
    render(<PreProductionChecklist jobId="job-1" />);

    expect(await screen.findByLabelText('Material correto verificado')).toBeChecked();
    expect(screen.getByLabelText('Cor/gravura verificada')).toBeChecked();
    expect(screen.getByLabelText('Máquina limpa e preparada')).not.toBeChecked();
  });

  it('concluir sobre rascunho existente usa upsert com onConflict job_id em vez de duplicar a linha', async () => {
    banco.leitura = { data: { ...linhaExistente, material_verified: true }, error: null };
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    expect(await screen.findByLabelText('Material correto verificado')).toBeChecked();
    for (const rotulo of [
      'Cor/gravura verificada',
      'Máquina limpa e preparada',
      'Ferramentas e insumos prontos',
    ]) {
      await userEvent.click(screen.getByLabelText(rotulo));
    }
    await userEvent.click(screen.getByText('Confirmar Checklist'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(banco.upserts).toHaveLength(1);
    expect(banco.upserts[0].opcoes).toEqual({ onConflict: 'job_id' });
    expect(banco.upserts[0].payload.completed_at).toEqual(expect.any(String));
  });

  it('checklist ja concluido aparece como concluido e nao oferece os itens de novo', async () => {
    banco.leitura = { data: { ...linhaExistente, completed_at: '2026-12-09T10:00:00Z' }, error: null };
    render(<PreProductionChecklist jobId="job-1" />);

    expect(await screen.findByText('Checklist pre-producao concluido')).toBeInTheDocument();
    expect(screen.queryByText('Confirmar Checklist')).toBeNull();
  });

  it('erro do banco avisa o operador e nao libera a OS', async () => {
    banco.erroUpsert = { message: 'falha' };
    const onComplete = vi.fn();
    render(<PreProductionChecklist jobId="job-1" onComplete={onComplete} />);

    await userEvent.click(await screen.findByLabelText('Material correto verificado'));
    await userEvent.click(screen.getByText('Salvar Rascunho'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao salvar checklist'));
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('falha na leitura aparece na tela e bloqueia a gravação até reler (AT.80)', async () => {
    banco.leitura = { data: null, error: { message: 'permission denied' } };
    render(<PreProductionChecklist jobId="job-1" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível ler o checklist');
    expect(screen.getByRole('button', { name: /Salvar Rascunho/ })).toBeDisabled();

    banco.leitura = { data: null, error: null };
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Salvar Rascunho/ })).toBeEnabled();
  });

  it('nao deixa salvar antes de a leitura do checklist gravado terminar', async () => {
    let responder: (v: unknown) => void = () => {};
    banco.leitura = new Promise((r) => { responder = r; }) as unknown as typeof banco.leitura;
    render(<PreProductionChecklist jobId="job-1" />);

    expect(screen.getByRole('status', { name: /carregando checklist/i })).toBeInTheDocument();
    expect(screen.queryByText('Salvar Rascunho')).toBeNull();

    responder({ data: { ...linhaExistente, material_verified: true }, error: null });
    expect(await screen.findByLabelText('Material correto verificado')).toBeChecked();
  });
});
