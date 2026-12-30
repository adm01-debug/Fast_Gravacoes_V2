import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, renderHook, screen, waitFor, act } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PermissionManager } from './PermissionManager';
import { PermissionMatrix } from './PermissionMatrix';
import { useRolePermissions } from '@/features/auth/hooks/useRolePermissions';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

// O `logger` da aplicacao grava telemetria em `error_logs` pelo mesmo client
// mockado, num flush de 2s em segundo plano. Quando esse flush caia dentro do
// teste, o `insert` espiao era chamado pela telemetria e o teste falhava por um
// INSERT que nao veio do togglePermission. Silenciar o logger isola a unidade.
vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), critical: vi.fn() },
}));

// `role` e `isCoordinator` juntos: o PermissionManager passou a olhar o papel
// real (`role === 'coordinator'`), porque a policy "Coordinators can manage
// permissions" usa app_private.has_role, que e estrito — admin nao satisfaz
// 'coordinator', e o isCoordinator do contexto inclui admin. Sem `role` no
// mock a tela trata o usuario como nao-coordenador e desabilita os toggles
// mesmo quando a leitura veio do banco, que e exatamente o caso do segundo
// teste. O derivado fica aqui porque outras telas ainda o leem.
vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({ role: 'coordinator', isCoordinator: true }),
}));

const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => toastError(...args),
    success: () => undefined,
  },
}));

type QueryResult = { data: Array<{ role?: string; permission: string }> | null; error: { message: string } | null };

const mockFrom = supabase.from as ReturnType<typeof vi.fn>;

// `role_permissions` e consultada de dois jeitos: .select().eq() (PermissionManager,
// via useRolePermissions) e .select() direto (PermissionMatrix). O mock responde aos dois.
function mockQuery(result: QueryResult) {
  // A.17.3: useRolePermissions encadeia dois eq (role e is_granted); a cadeia
  // devolve a si mesma e resolve no await, como o PostgREST.
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    then: (onFulfilled: (value: QueryResult) => unknown) => Promise.resolve(result).then(onFulfilled),
  };
  mockFrom.mockReturnValue(chain as never);
}

const dbError: QueryResult = { data: null, error: { message: 'permission denied for table role_permissions' } };

describe('Telas de permissao quando a consulta ao banco falha', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('PermissionManager avisa que os dados nao vieram do banco e bloqueia os toggles', async () => {
    mockQuery(dbError);

    render(
      <TooltipProvider>
        <PermissionManager />
      </TooltipProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Dados não vindos do banco/)).toBeInTheDocument();
    });

    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThan(0);
    switches.forEach(toggle => expect(toggle).toBeDisabled());
  });

  it('PermissionManager mantem os toggles liberados quando a leitura vem do banco', async () => {
    mockQuery({ data: [{ permission: 'jobs:read' }], error: null });

    render(
      <TooltipProvider>
        <PermissionManager />
      </TooltipProvider>
    );

    const switches = await waitFor(() => {
      const found = screen.getAllByRole('switch');
      expect(found.length).toBeGreaterThan(0);
      return found;
    });

    expect(screen.queryByText(/Dados não vindos do banco/)).toBeNull();
    switches.forEach(toggle => expect(toggle).not.toBeDisabled());
  });

  it('PermissionMatrix avisa que a matriz exibida e o mapa estatico', async () => {
    mockQuery(dbError);

    render(<PermissionMatrix />);

    await waitFor(() => {
      expect(screen.getByText(/Dados não vindos do banco/)).toBeInTheDocument();
    });
  });

  it('togglePermission recusa gravar quando a leitura falhou, sem passar pela UI', async () => {
    const deleteSpy = vi.fn();
    const insertSpy = vi.fn();
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => Promise.resolve(dbError) }),
      delete: deleteSpy,
      insert: insertSpy,
    } as never);

    const { result } = renderHook(() => useRolePermissions('coordinator'));

    // Fallback estatico aplicado: a lista exibida nao veio do banco.
    await waitFor(() => {
      expect(result.current.isStale).toBe(true);
      expect(result.current.permissions.length).toBeGreaterThan(0);
    });

    await act(async () => {
      await result.current.togglePermission('coordinator', result.current.permissions[0]);
    });

    expect(deleteSpy).not.toHaveBeenCalled();
    expect(insertSpy).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/não vieram do banco/));
  });
});
