import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import React from 'react';
import AuthPage from './AuthPage';

const checkPreAuthGate = vi.hoisted(() => vi.fn());
const signInWithOAuth = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, useNavigate: () => vi.fn() };
});

// importOriginal: o AuthErrorBoundary carrega @/i18n, que usa initReactI18next.
vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }),
}));

vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'dark', setTheme: vi.fn() }) }));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: null, signIn: vi.fn(), signOut: vi.fn() }),
  useAuthenticatorAssuranceLevel: () => ({
    checked: true,
    needsMfaChallenge: false,
    hasNoVerifiedFactor: false,
    challengeableFactorId: null,
    factorsUnavailable: false,
    refresh: vi.fn(),
  }),
}));

vi.mock('@/features/auth/services/authService', () => ({
  AuthService: { checkPreAuthGate: () => checkPreAuthGate() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { mfa: {} }, from: () => ({ insert: vi.fn() }) },
}));

vi.mock('@/integrations/lovable/index', () => ({
  lovable: { auth: { signInWithOAuth: (...a: unknown[]) => signInWithOAuth(...a) } },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a: unknown[]) => toastError(...a), info: vi.fn(), success: vi.fn() },
}));

vi.mock('@/components/layout/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }));

vi.mock('@/components/auth/AuthLoginForm', () => ({
  AuthLoginForm: ({ onGoogleLogin }: { onGoogleLogin: () => void }) => (
    <button onClick={onGoogleLogin}>Entrar com Google</button>
  ),
}));

vi.mock('@/components/auth/MFALoginVerification', () => ({
  MFALoginVerification: () => null,
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <AuthPage />
    </MemoryRouter>,
  );

describe('AuthPage: login Google passa pelo gate de IP/geo (A.15.41)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signInWithOAuth.mockResolvedValue({ redirected: true });
  });

  it('nao abre o OAuth quando o gate bloqueia por geografia', async () => {
    checkPreAuthGate.mockResolvedValue({ locked: false, geo_blocked: true, block_reason: 'Pais bloqueado' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Pais bloqueado'));
    expect(signInWithOAuth).not.toHaveBeenCalled();
  });

  it('nao abre o OAuth quando o IP esta bloqueado', async () => {
    checkPreAuthGate.mockResolvedValue({ locked: false, blocked_by_ip: true, block_reason: 'IP nao permitido' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('IP nao permitido'));
    expect(signInWithOAuth).not.toHaveBeenCalled();
  });

  it('nao abre o OAuth quando o gate esta em rate limit', async () => {
    checkPreAuthGate.mockResolvedValue({ locked: true, rate_limited: true, message: 'Muitas tentativas' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Muitas tentativas'));
    expect(signInWithOAuth).not.toHaveBeenCalled();
  });

  it('abre o OAuth quando o gate libera', async () => {
    checkPreAuthGate.mockResolvedValue({ locked: false });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }));

    await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledWith('google', { redirect_uri: window.location.origin }));
    expect(toastError).not.toHaveBeenCalled();
  });
});
