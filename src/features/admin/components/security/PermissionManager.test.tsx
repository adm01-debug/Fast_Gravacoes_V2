import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PermissionManager } from './PermissionManager';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useRolePermissions } from '@/features/auth/hooks/useRolePermissions';

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/features/auth/hooks/useRolePermissions', () => ({
  useRolePermissions: vi.fn(),
}));

const mockUseAuth = useAuth as unknown as ReturnType<typeof vi.fn>;
const mockUseRolePermissions = useRolePermissions as unknown as ReturnType<typeof vi.fn>;

function setRole(role: 'admin' | 'coordinator') {
  mockUseAuth.mockReturnValue({
    role,
    isCoordinator: role === 'coordinator' || role === 'admin',
    isAdmin: role === 'admin',
    isManager: false,
    isOperator: false,
  });
}

describe('PermissionManager - trava de papel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseRolePermissions.mockReturnValue({
      permissions: ['jobs:read'],
      isLoading: false,
      isSaving: false,
      fetchPermissions: vi.fn(),
      togglePermission: vi.fn(),
      hasPermission: vi.fn(),
    });
  });

  it('desabilita os toggles para admin, que a policy não aceita', () => {
    setRole('admin');

    render(
      <TooltipProvider>
        <PermissionManager />
      </TooltipProvider>,
    );

    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThan(0);
    expect(switches.every((element) => element.hasAttribute('disabled'))).toBe(true);
    expect(screen.getByText(/Apenas coordenadores podem modificar permissões/)).toBeInTheDocument();
  });

  it('mantém os toggles habilitados para coordinator', () => {
    setRole('coordinator');

    render(
      <TooltipProvider>
        <PermissionManager />
      </TooltipProvider>,
    );

    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThan(0);
    expect(switches.some((element) => element.hasAttribute('disabled'))).toBe(false);
  });
});
