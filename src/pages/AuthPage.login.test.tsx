// A.22.17: login por senha na AuthPage (o AuthPage.mfaBlocked.test cobre o 2FA).
// Usa o AuthLoginForm real: o caminho testado e o que o usuario digita.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AuthPage from './AuthPage';

const { signInMock, toastErrorMock, toastSuccessMock } = vi.hoisted(() => ({
  signInMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

// importOriginal: o AuthErrorBoundary carrega @/i18n, que usa initReactI18next.
vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key) }),
}));
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'dark', setTheme: vi.fn() }) }));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: null, signIn: signInMock, signOut: vi.fn() }),
  useAuthenticatorAssuranceLevel: () => ({
    checked: true,
    needsMfaChallenge: false,
    challengeableFactorId: null,
    factorsUnavailable: false,
    refresh: vi.fn(),
  }),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { mfa: {} }, rpc: vi.fn() } }));
vi.mock('@/integrations/lovable/index', () => ({ lovable: { auth: { signInWithOAuth: vi.fn() } } }));
vi.mock('@/components/layout/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }));
vi.mock('@/components/auth/MFALoginVerification', () => ({ MFALoginVerification: () => null }));
vi.mock('sonner', () => ({ toast: { error: toastErrorMock, success: toastSuccessMock, info: vi.fn() } }));

// O Checkbox do Radix mede o proprio tamanho; jsdom nao tem ResizeObserver.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const EMAIL = 'maria@fastgravacoes.com.br';

function entrar(email: string, senha: string) {
  fireEvent.change(screen.getByLabelText('auth.email'), { target: { value: email } });
  fireEvent.change(document.getElementById('login-password') as HTMLInputElement, { target: { value: senha } });
  fireEvent.submit(screen.getByRole('button', { name: 'auth.login' }).closest('form') as HTMLFormElement);
}

describe('AuthPage: login por senha', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    signInMock.mockResolvedValue({ error: null });
    render(
      <MemoryRouter>
        <AuthPage />
      </MemoryRouter>,
    );
  });

  it('envia e-mail e senha uma vez e confirma o acesso', async () => {
    entrar(EMAIL, 'senha-correta');

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('auth.loginSuccess'));
    expect(signInMock).toHaveBeenCalledTimes(1);
    expect(signInMock).toHaveBeenCalledWith(EMAIL, 'senha-correta');
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it('senha curta e e-mail inválido mostram o erro e não chamam o servidor', () => {
    entrar('nao-e-email', '123');

    expect(screen.getByText('auth.invalidEmail')).toBeInTheDocument();
    expect(screen.getByText('auth.passwordMinLength')).toBeInTheDocument();
    expect(signInMock).not.toHaveBeenCalled();
  });

  it('credencial errada mostra o erro e libera o botão para nova tentativa', async () => {
    signInMock.mockResolvedValue({ error: new Error('Invalid login credentials') });

    entrar(EMAIL, 'senha-errada');

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('auth.loginError'));
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'auth.login' })).toBeEnabled();
  });

  it('conta bloqueada informa o prazo', async () => {
    signInMock.mockResolvedValue({ error: { isLockout: true, remainingMinutes: 7 } });

    entrar(EMAIL, 'senha-errada');

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(
        'Conta Bloqueada',
        expect.objectContaining({ description: expect.stringContaining('7 minuto') }),
      ),
    );
  });

  it('"Lembrar meu e-mail" grava o e-mail, e nunca a senha', async () => {
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lembrar meu e-mail' }));

    entrar(EMAIL, 'senha-correta');

    await waitFor(() => expect(signInMock).toHaveBeenCalled());
    expect(localStorage.getItem('rememberedEmail')).toBe(EMAIL);
    expect(JSON.stringify({ ...localStorage })).not.toContain('senha-correta');
  });
});
