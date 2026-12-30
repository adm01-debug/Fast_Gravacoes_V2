import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MFASettings } from './MFASettings';

const mocks = vi.hoisted(() => ({
  unenroll: vi.fn(),
  refreshFactors: vi.fn(),
  requireReauth: vi.fn(),
}));

vi.mock('@/features/auth', () => ({
  useMFA: () => ({
    factors: [
      {
        id: 'factor-1',
        factor_type: 'totp',
        status: 'verified',
        created_at: '2026-01-01T00:00:00Z',
        friendly_name: 'Celular do gestor',
      },
    ],
    isLoading: false,
    isMFAEnabled: true,
    unenroll: mocks.unenroll,
    refreshFactors: mocks.refreshFactors,
  }),
}));

vi.mock('@/contexts/ReauthContext', () => ({
  useReauth: () => ({
    requireReauth: mocks.requireReauth,
    isReauthenticated: false,
    lastReauthAt: null,
  }),
}));

vi.mock('./MFAEnroll', () => ({ MFAEnroll: () => null }));

describe('MFASettings — remoção do segundo fator exige re-autenticação (etapa 233)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.unenroll.mockResolvedValue(true);
  });

  const abrirConfirmacao = () => {
    render(<MFASettings />);
    // O primeiro botão do cartão de fatores é o de remover (ícone de lixeira).
    fireEvent.click(screen.getAllByRole('button')[0]);
  };

  const digitarCodigo = (codigo = '123456') => {
    fireEvent.change(screen.getByLabelText('Código do aplicativo autenticador'), { target: { value: codigo } });
  };

  it('pede a senha em vez de remover o fator direto', () => {
    abrirConfirmacao();
    digitarCodigo();
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    expect(mocks.requireReauth).toHaveBeenCalledWith('disable_mfa', expect.any(Function));
    // Sem a re-autenticação a ação não acontece.
    expect(mocks.unenroll).not.toHaveBeenCalled();
  });

  it('remove o fator depois que a senha é confirmada', () => {
    mocks.requireReauth.mockImplementation((_action, onSuccess) => onSuccess());
    abrirConfirmacao();
    digitarCodigo();
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    expect(mocks.unenroll).toHaveBeenCalledWith('factor-1', '123456');
  });

  it('não deixa remover enquanto o código do autenticador estiver incompleto', () => {
    abrirConfirmacao();
    digitarCodigo('12');

    expect(screen.getByRole('button', { name: 'Remover' })).toBeDisabled();
    expect(mocks.requireReauth).not.toHaveBeenCalled();
  });

  it('mantém o diálogo aberto quando o código é recusado', async () => {
    mocks.requireReauth.mockImplementation((_action, onSuccess) => onSuccess());
    mocks.unenroll.mockResolvedValue(false);
    abrirConfirmacao();
    digitarCodigo();
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(mocks.unenroll).toHaveBeenCalled());
    expect(screen.getByLabelText('Código do aplicativo autenticador')).toBeInTheDocument();
  });
});