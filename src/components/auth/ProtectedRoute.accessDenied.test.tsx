import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// #161: quem abria um link sem permissao recebia so um toast de 8s e era
// jogado na home. Nao existia tela dizendo o que faltava nem como pedir acesso.

const auth: { role: string | null } = { role: 'operator' };

vi.mock('@/features/auth', () => ({
  useAuth: () => ({
    user: { id: 'u-1' },
    role: auth.role,
    isLoading: false,
    roleLoadFailed: false,
    refetchUserData: vi.fn(),
  }),
  useAuthenticatorAssuranceLevel: () => ({
    hasNoVerifiedFactor: false,
    aalChecked: true,
    checked: true,
    needsMfaChallenge: false,
    currentLevel: 'aal2',
    nextLevel: 'aal2',
    hasVerifiedFactor: true,
  }),
  useRBAC: () => ({ hasPermission: () => true, isPermissionLoading: false }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() } }));

vi.mock('@/features/admin/hooks/useFeatureFlags', () => ({
  useFeatureFlags: () => ({ isEnabled: () => true, flags: [], isLoading: false, setFlag: vi.fn() }),
}));

import { ProtectedRoute } from './ProtectedRoute';

function renderComRota() {
  return render(
    <MemoryRouter initialEntries={['/admin/segredo']}>
      <Routes>
        <Route
          path="/admin/segredo"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager']}>
              <div>conteudo secreto</div>
            </ProtectedRoute>
          }
        />
        <Route path="/operator" element={<div>home do operador</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute — tela de acesso negado', () => {
  it('mostra uma tela explicando o que falta, em vez de redirecionar calado', () => {
    auth.role = 'operator';
    renderComRota();

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Sem acesso a esta área')).toBeInTheDocument();
    expect(screen.getByText(/Administrador ou Gestor/)).toBeInTheDocument();
    expect(screen.getByText(/Seu perfil atual é/)).toBeInTheDocument();
    expect(screen.queryByText('conteudo secreto')).toBeNull();
  });

  it('o botao inicial leva para a rota segura do perfil', () => {
    auth.role = 'operator';
    renderComRota();
    fireEvent.click(screen.getByRole('button', { name: /Ir para a página inicial/ }));
    expect(screen.getByText('home do operador')).toBeInTheDocument();
  });

  it('quem tem o perfil exigido continua vendo a tela', () => {
    auth.role = 'admin';
    renderComRota();
    expect(screen.getByText('conteudo secreto')).toBeInTheDocument();
    expect(screen.queryByText('Sem acesso a esta área')).toBeNull();
  });
});
