import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ChangePasswordCard } from './ChangePasswordCard';

const mocks = vi.hoisted(() => ({
  updateUser: vi.fn(),
  requireReauth: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { updateUser: mocks.updateUser, signOut: vi.fn() } },
}));

vi.mock('@/contexts/ReauthContext', () => ({
  useReauth: () => ({
    requireReauth: mocks.requireReauth,
    isReauthenticated: false,
    lastReauthAt: null,
  }),
}));

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }));

describe('ChangePasswordCard ? troca de senha estando logado', () => {
  beforeEach(() => {
    mocks.updateUser.mockReset();
    mocks.requireReauth.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastError.mockReset();
    // Simula o dialogo de re-autenticacao aprovando a acao na hora.
    mocks.requireReauth.mockImplementation((_acao: string, cb: () => void) => cb());
  });

  const preencher = (senha: string, confirmacao: string) => {
    fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: senha } });
    fireEvent.change(screen.getByLabelText('Confirmar nova senha'), { target: { value: confirmacao } });
  };

  const enviar = () => fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));

  it('recusa senha fraca sem chamar o servidor', async () => {
    render(<ChangePasswordCard />);
    preencher('123', '123');
    enviar();

    // A mensagem vem do schema compartilhado (passwordPolicy) e cita o minimo.
    expect(await screen.findByText(/pelo menos/i)).toBeInTheDocument();
    expect(mocks.requireReauth).not.toHaveBeenCalled();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it('recusa quando a confirmacao nao confere', async () => {
    render(<ChangePasswordCard />);
    preencher('SenhaForte1', 'SenhaForte2');
    enviar();

    expect(await screen.findByText('As senhas n\u00e3o coincidem')).toBeInTheDocument();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it('exige a senha atual antes de gravar e salva quando aprovada', async () => {
    mocks.updateUser.mockResolvedValue({ error: null });
    render(<ChangePasswordCard />);
    preencher('SenhaForte1', 'SenhaForte1');
    enviar();

    expect(mocks.requireReauth).toHaveBeenCalledWith('change_password', expect.any(Function));
    await waitFor(() =>
      expect(mocks.updateUser).toHaveBeenCalledWith({ password: 'SenhaForte1' }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('mostra o motivo quando o servidor recusa', async () => {
    mocks.updateUser.mockResolvedValue({ error: { message: 'Senha ja usada recentemente' } });
    render(<ChangePasswordCard />);
    preencher('SenhaForte1', 'SenhaForte1');
    enviar();

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });
});