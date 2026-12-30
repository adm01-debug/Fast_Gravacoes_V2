import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ResetPasswordPage from './ResetPasswordPage';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      // Sessao de recuperacao valida: a tela mostra o formulario de nova senha.
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'tok' } }, error: null }),
      setSession: vi.fn(),
      updateUser: vi.fn(),
    },
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (chave: string, padrao?: string) => padrao ?? chave, i18n: { language: 'pt-BR' } }),
}));

function renderizar() {
  return render(
    <MemoryRouter>
      <ResetPasswordPage />
    </MemoryRouter>,
  );
}

describe('ResetPasswordPage - indicador de forca da senha (A.15.43)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // A verificacao de vazamento consulta a API externa; no teste ela falha em
    // silencio (o componente trata) e nao trava a suite.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sem rede')));
  });

  it('mostra a forca da senha enquanto o usuario digita, nao so a regra em texto', async () => {
    const user = userEvent.setup();
    renderizar();

    const campo = await screen.findByLabelText(/Nova senha/i);
    await user.type(campo, 'abc');

    // Rotulo do medidor + lista de requisitos: o indicador esta montado.
    await waitFor(() => {
      expect(screen.getByText(/For.a da senha/i)).toBeTruthy();
    });
    expect(screen.getByText(/Caractere especial/i)).toBeTruthy();

    await user.type(campo, 'defghA1!');
    await waitFor(() => {
      expect(screen.getByText(/^Forte$/)).toBeTruthy();
    });
  });
});
