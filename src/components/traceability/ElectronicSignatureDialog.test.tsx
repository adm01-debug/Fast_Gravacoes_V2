import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// AT.28: a assinatura eletronica passou a ser validada e aplicada no servidor
// (edge apply-signed-lot-status). O dialogo nao confere senha nem altera dado:
// entrega senha + motivo para quem chama e mostra o resultado. O teste antigo
// checava o fetch cru a /auth/v1/token e o invoke de security-alert dentro do
// componente - os dois sairam do navegador.
const { toastError, toastSuccess } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { error: toastError, success: toastSuccess } }));

import { ElectronicSignatureDialog } from './ElectronicSignatureDialog';

function preencher(senha: string, motivo: string) {
  if (senha) fireEvent.change(screen.getByLabelText('Senha de Confirmação'), { target: { value: senha } });
  if (motivo) fireEvent.change(screen.getByLabelText(/Motivo da Alteração/), { target: { value: motivo } });
}

describe('ElectronicSignatureDialog (AT.28)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('entrega senha e motivo para o servidor e fecha ao aplicar', async () => {
    const onConfirm = vi.fn().mockResolvedValue({ applied: true, appliedIds: ['l-1'], abortedIds: [] });
    const onOpenChange = vi.fn();
    render(<ElectronicSignatureDialog open onOpenChange={onOpenChange} onConfirm={onConfirm} />);

    preencher('senha-certa', 'desvio de cor');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ reason: 'desvio de cor', password: 'senha-certa' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toastSuccess).toHaveBeenCalled();
  });

  it('sem senha nem chega a chamar o servidor', async () => {
    const onConfirm = vi.fn();
    render(<ElectronicSignatureDialog open onOpenChange={() => {}} onConfirm={onConfirm} />);

    preencher('', 'motivo');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Senha de assinatura é obrigatória'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('motivo com menos de 5 caracteres (sem as pontas) nao chega ao servidor', async () => {
    const onConfirm = vi.fn();
    render(<ElectronicSignatureDialog open onOpenChange={() => {}} onConfirm={onConfirm} />);

    preencher('senha-certa', '  ok    ');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining('mínimo de 5 caracteres')));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('operacao nao aplicada nao fecha nem comemora', async () => {
    const onConfirm = vi
      .fn()
      .mockResolvedValue({ applied: false, appliedIds: [], abortedIds: ['l-1'], message: 'Lote mudou' });
    const onOpenChange = vi.fn();
    render(<ElectronicSignatureDialog open onOpenChange={onOpenChange} onConfirm={onConfirm} />);

    preencher('senha-certa', 'motivo');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Lote mudou'));
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('senha recusada pelo servidor aparece como erro e o dialog continua aberto', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('Senha incorreta.'));
    const onOpenChange = vi.fn();
    render(<ElectronicSignatureDialog open onOpenChange={onOpenChange} onConfirm={onConfirm} />);

    preencher('senha-errada', 'desvio de cor');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e Assinar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Senha incorreta.'));
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
