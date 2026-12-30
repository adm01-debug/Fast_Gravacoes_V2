import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// G15N38 / G15N40: o bypass do papel `admin` (ProtectedRoute) e a ausencia de
// "flash" de conteudo protegido enquanto a sessao carrega ou antes do redirect
// para /auth nao tinham teste. O unico E2E de admin so entrava com a conta
// coordinator.

const auth = {
  user: { id: 'u-1' } as { id: string } | null,
  role: 'admin' as string | null,
  isLoading: false,
};
const mfa = { hasNoVerifiedFactor: false, needsMfaChallenge: false, checked: true };

vi.mock('@/features/auth', () => ({
  useAuth: () => ({
    user: auth.user,
    role: auth.role,
    isLoading: auth.isLoading,
    roleLoadFailed: false,
    refetchUserData: vi.fn(),
  }),
  useAuthenticatorAssuranceLevel: () => ({
    hasNoVerifiedFactor: mfa.hasNoVerifiedFactor,
    aalChecked: mfa.checked,
    checked: mfa.checked,
    needsMfaChallenge: mfa.needsMfaChallenge,
    currentLevel: 'aal2',
    nextLevel: 'aal2',
    hasVerifiedFactor: !mfa.hasNoVerifiedFactor,
  }),
  useRBAC: () => ({ hasPermission: () => false, isPermissionLoading: false }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() } }));
vi.mock('@/features/admin/hooks/useFeatureFlags', () => ({
  useFeatureFlags: () => ({ isEnabled: () => true, flags: [], isLoading: false, setFlag: vi.fn() }),
}));

import { ProtectedRoute } from './ProtectedRoute';

function renderRota(props: { allowedRoles?: Parameters<typeof ProtectedRoute>[0]['allowedRoles']; requiredPermission?: string }) {
  return render(
    <MemoryRouter initialEntries={['/area']}>
      <Routes>
        <Route
          path="/area"
          element={
            <ProtectedRoute {...props}>
              <div>conteudo protegido</div>
            </ProtectedRoute>
          }
        />
        <Route path="/auth" element={<div>tela de login</div>} />
        <Route path="/mfa-enrollment" element={<div>cadastro de MFA</div>} />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute — bypass de admin e ausencia de flash', () => {
  beforeEach(() => {
    auth.user = { id: 'u-1' };
    auth.role = 'admin';
    auth.isLoading = false;
    mfa.hasNoVerifiedFactor = false;
    mfa.needsMfaChallenge = false;
    mfa.checked = true;
  });

  it('admin entra em rota que lista so outro papel', () => {
    renderRota({ allowedRoles: ['coordinator'] });
    expect(screen.getByText('conteudo protegido')).toBeInTheDocument();
  });

  it('admin entra mesmo quando a permissao exigida seria negada pelo RBAC', () => {
    renderRota({ requiredPermission: 'jobs.delete' });
    expect(screen.getByText('conteudo protegido')).toBeInTheDocument();
  });

  it('o mesmo caso para coordinator (sem o bypass) cai na tela de acesso negado', () => {
    auth.role = 'coordinator';
    renderRota({ allowedRoles: ['admin'] });
    expect(screen.getByText('Sem acesso a esta área')).toBeInTheDocument();
    expect(screen.queryByText('conteudo protegido')).toBeNull();
  });

  it('o bypass nao pula o cadastro obrigatorio de MFA do papel elevado', () => {
    mfa.hasNoVerifiedFactor = true;
    renderRota({ allowedRoles: ['coordinator'] });
    expect(screen.getByText('cadastro de MFA')).toBeInTheDocument();
    expect(screen.queryByText('conteudo protegido')).toBeNull();
  });

  it('enquanto a sessao carrega mostra so o carregando, sem o conteudo protegido', () => {
    auth.isLoading = true;
    renderRota({ allowedRoles: ['admin'] });
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
    expect(screen.queryByText('conteudo protegido')).toBeNull();
  });

  it('sem sessao redireciona para /auth sem renderizar o conteudo', () => {
    auth.user = null;
    auth.role = null;
    renderRota({ allowedRoles: ['admin'] });
    expect(screen.getByText('tela de login')).toBeInTheDocument();
    expect(screen.queryByText('conteudo protegido')).toBeNull();
  });
});
