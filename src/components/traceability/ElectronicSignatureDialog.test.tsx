import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// F-012: a assinatura eletronica so vale se a senha for conferida contra o
// Supabase Auth (grant_type=password) ANTES de qualquer operacao. Antes o
// dialog aceitava qualquer texto como senha.
const { getUser, invoke, toastError, toastSuccess } = vi.hoisted(() => ({
  getUser: vi.fn(),
  invoke: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser },
    functions: { invoke },
  },
}));
vi.mock('sonner', () => ({ toast: { error: toastError, success: toastSuccess } }));

import { ElectronicSignatureDialog } from './ElectronicSignatureDialog';

function preencher(senha: string, motivo: string) {
  if (senha) fireEvent.change(screen.getByLabelText('Senha de Confirmação'), { target: { value: senha } });
  if (motivo) fireEvent.change(screen.getByLabelText(/Motivo da Alteração/), { target: { value: motivo } });
}

describe('ElectronicSignatureDialog (F-012)', () => {
  const fetchOriginal = globalThis.fetch;
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { email: 'ana@exemplo.com' } } });
    invoke.mockResolvedValue({ data: {}, error: null });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = fetchOriginal;
  });

  it('senha incorreta no Auth bloqueia: onConfirm nao e chamado e nada e auditado', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400 });
    const onConfirm = vi.fn();
    render(<ElectronicSignatureDialog open onOpenChange={() => {}} onConfirm={onConfirm} />);

    preencher('senha-errada', 'desvio de cor');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Senha incorreta'));
    expect(String(fetchMock.mock.calls[0][0])).toContain('/auth/v1/token?grant_type=password');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: 'ana@exemplo.com',
      password: 'senha-errada',
    });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('sem senha nem chega a consultar o Auth', async () => {
    const onConfirm = vi.fn();
    render(<ElectronicSignatureDialog open onOpenChange={() => {}} onConfirm={onConfirm} />);

    preencher('', 'motivo');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Senha de assinatura é obrigatória'));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('senha correta aplica a operacao, audita e fecha o dialog', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const onConfirm = vi.fn().mockResolvedValue({ applied: true, appliedIds: ['l-1'], abortedIds: [] });
    const onOpenChange = vi.fn();
    render(<ElectronicSignatureDialog open onOpenChange={onOpenChange} onConfirm={onConfirm} />);

    preencher('senha-certa', 'desvio de cor');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('desvio de cor'));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(invoke).toHaveBeenCalledWith(
      'security-alert',
      expect.objectContaining({
        body: expect.objectContaining({ event_type: 'electronic_signature' }),
      }),
    );
    expect(toastSuccess).toHaveBeenCalled();
  });

  it('operacao nao aplicada nao gera entrada de auditoria', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const onConfirm = vi
      .fn()
      .mockResolvedValue({ applied: false, appliedIds: [], abortedIds: ['l-1'], message: 'Lote mudou' });
    render(<ElectronicSignatureDialog open onOpenChange={() => {}} onConfirm={onConfirm} />);

    preencher('senha-certa', 'motivo');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Lote mudou'));
    expect(invoke).not.toHaveBeenCalled();
  });
});
