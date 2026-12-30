import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useRBAC } from './useRBAC';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

const mockFrom = supabase.from as ReturnType<typeof vi.fn>;

function Wrapper({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function mockSupabaseResult(data: Array<{ permission: string }> | string[] | null, error: unknown = null) {
  // A.17.3: a consulta encadeia dois eq (role e is_granted); o mock precisa
  // devolver a propria cadeia e resolver no await, como o PostgREST.
  const chainMock = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    then: (resolve: (value: { data: unknown; error: unknown }) => unknown) =>
      Promise.resolve({ data, error }).then(resolve),
  };
  mockFrom.mockReturnValue(chainMock as never);
}

/**
 * Cliente falso que respeita o filtro is_granted, como o PostgREST: linha com
 * is_granted=false nao volta na consulta.
 */
function mockSupabaseRespeitandoGrant(rows: Array<{ permission: string; is_granted?: boolean }>) {
  const filtros: Record<string, unknown> = {};
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: (coluna: string, valor: unknown) => {
      filtros[coluna] = valor;
      return chain;
    },
    then: (resolve: (value: unknown) => unknown) => {
      const data = rows
        .filter((linha) => filtros.is_granted === undefined || (linha.is_granted ?? true) === filtros.is_granted)
        .map((linha) => ({ permission: linha.permission }));
      return Promise.resolve({ data, error: null }).then(resolve);
    },
  };
  mockFrom.mockReturnValue(chain as never);
  return filtros;
}

function mockUseAuth(overrides: Record<string, unknown> = {}) {
  return {
    role: 'operator' as const,
    isCoordinator: false,
    isManager: false,
    isOperator: true,
    isAdmin: false,
    isLoading: false,
    ...overrides,
  };
}

vi.mock('./useAuth', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    useAuth: vi.fn(),
  };
});

import { useAuth } from './useAuth';

describe('useRBAC - permissoes do banco (F-007)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('usa permissoes do banco como fonte primaria', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    // 'jobs:create' nao existe no mapa estatico do operator: prova que veio do banco.
    mockSupabaseResult([{ permission: 'jobs:create' }, { permission: 'inventory:read' }]);

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.permissions).toContain('jobs:create');
    });
    expect(result.current.hasPermission('jobs:create')).toBe(true);
    expect(result.current.hasPermission('jobs:delete')).toBe(false);
  });

  it('faz fallback para o mapa estatico quando a consulta falha', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    mockSupabaseResult(null, new Error('network'));

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(mockFrom).toHaveBeenCalled();
    });
    // Operator tem jobs:read estatico; jobs:create e exclusivo do banco e deve sumir no fallback.
    expect(result.current.hasPermission('jobs:read')).toBe(true);
    expect(result.current.hasPermission('jobs:create')).toBe(false);
  });

  it('banco autoritativo: permissao presente no mapa estatico mas ausente no banco e negada (revogacao F-007)', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    // operator tem 'jobs:read' e 'machines:read' no mapa estático, mas o banco
    // revogou (nao retorna). A uniao antiga reconcederia; o banco-autoritativo nega.
    mockSupabaseResult([{ permission: 'jobs:read' }]);

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.permissions).toEqual(['jobs:read']);
    });
    expect(result.current.hasPermission('jobs:read')).toBe(true);
    expect(result.current.hasPermission('machines:read')).toBe(false);
    expect(result.current.hasPermission('quality:read')).toBe(false);
  });

  it('recurso:all cobre permissoes com dois-pontos e com ponto', async () => {
    // Operator NAO tem inventory:adjust no mapa estatico: prova que resource:all concede.
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    mockSupabaseResult([{ permission: 'inventory:all' }]);

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.permissions).toContain('inventory:all');
    });
    expect(result.current.hasPermission('inventory:adjust')).toBe(true);
    expect(result.current.hasPermission('inventory.adjust')).toBe(true);
  });

  it('admin tem acesso total independente do banco', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ ...mockUseAuth(), role: 'admin', isAdmin: true });
    mockSupabaseResult([]);

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.hasPermission('anything:any')).toBe(true);
    });
  });
});

describe('useRBAC - permissao revogada (A.17.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('permissao com is_granted=false nao vale, mesmo presente no banco', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    mockSupabaseRespeitandoGrant([
      { permission: 'jobs:read', is_granted: false },
      { permission: 'jobs:create', is_granted: true },
    ]);

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isPermissionLoading).toBe(false);
    });
    expect(result.current.hasPermission('jobs:read')).toBe(false);
    expect(result.current.hasPermission('jobs:create')).toBe(true);
  });
});

describe('useRBAC - fetch condicional (F-007 threads rodada 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enabled:false pula a consulta ao banco e usa o mapa estatico', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    // Operator tem jobs:read no mapa estatico; sem a chamada ao banco, o
    // fallback estatico resolve na hora (isPermissionLoading=false e fechado).
    const { result } = renderHook(() => useRBAC({ enabled: false }), { wrapper: Wrapper });

    expect(result.current.hasPermission('jobs:read')).toBe(true);
    expect(result.current.hasPermission('jobs:create')).toBe(false);
    expect(result.current.isPermissionLoading).toBe(false);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('isPermissionLoading fica true enquanto o banco nao responde e false ao resolver', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    let resolveFetch: (v: unknown) => void = () => {};
    const pending = new Promise((resolve) => {
      resolveFetch = resolve;
    });
    // Dois eq encadeados (role e is_granted) antes de resolver.
    const chainMock = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn(() => ({ eq: () => pending })),
    };
    (mockFrom as ReturnType<typeof vi.fn>).mockReturnValue(chainMock as never);

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isPermissionLoading).toBe(true);
    });
    resolveFetch({ data: [{ permission: 'jobs:read' }], error: null });
    await waitFor(() => {
      expect(result.current.isPermissionLoading).toBe(false);
    });
    expect(result.current.hasPermission('jobs:read')).toBe(true);
  });

  it('admin nao consulta o banco e isPermissionLoading fica false (bypass implicito)', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ ...mockUseAuth(), role: 'admin', isAdmin: true });

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isPermissionLoading).toBe(false);
    });
    expect(result.current.hasPermission('any:thing')).toBe(true);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('sem sessao (role null) nunca trava o gate: isPermissionLoading fecha e permissao e negada', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ ...mockUseAuth(), role: null, isLoading: false });

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isPermissionLoading).toBe(false);
    });
    // Sem role nao ha permissao, mesmo que o banco tivesse linhas.
    expect(result.current.hasPermission('jobs:read')).toBe(false);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('enquanto a sessao carrega, o gate permanece aberto (isPermissionLoading true) e so fecha depois', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ ...mockUseAuth(), role: null, isLoading: true });

    const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });

    // Ainda carregando: o gate nao decidiu.
    expect(result.current.isPermissionLoading).toBe(true);
  });

  // Offline o TanStack Query pausa a consulta por padrao; o gate de rota ficaria
  // preso em "Carregando..." em vez de cair no mapa estatico.
  it('sem rede a consulta roda, falha e o gate fecha com o mapa estatico', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    mockSupabaseResult(null, new Error('Failed to fetch'));
    onlineManager.setOnline(false);
    try {
      const { result } = renderHook(() => useRBAC(), { wrapper: Wrapper });
      await waitFor(() => {
        expect(result.current.isPermissionLoading).toBe(false);
      });
      expect(result.current.hasPermission('jobs:read')).toBe(true);
    } finally {
      onlineManager.setOnline(true);
    }
  });

  // A consulta e compartilhada entre as instancias: a reconsulta disparada por
  // um componente filho nao pode derrubar o que o gate da rota ja tinha lido.
  it('reconsulta que falha nao troca as permissoes do banco pelo mapa estatico', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue(mockUseAuth());
    mockSupabaseResult([{ permission: 'jobs:create' }]);
    const client = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const gate = renderHook(() => useRBAC(), { wrapper });
    await waitFor(() => {
      expect(gate.result.current.permissions).toEqual(['jobs:create']);
    });

    mockSupabaseResult(null, new Error('Failed to fetch'));
    const filho = renderHook(() => useRBAC(), { wrapper });
    await waitFor(() => {
      expect(mockFrom).toHaveBeenCalledTimes(2);
      expect(client.isFetching()).toBe(0);
    });

    expect(gate.result.current.permissions).toEqual(['jobs:create']);
    expect(filho.result.current.permissions).toEqual(['jobs:create']);
  });
});


describe('catalogo deriva do mapa real (fonte unica F-007)', () => {
  it('AVAILABLE_PERMISSIONS e a uniao exata de ROLE_PERMISSIONS (sem vocab divergente)', async () => {
    const { ROLE_PERMISSIONS, AVAILABLE_PERMISSIONS } = await import('../permissions');
    const expected = Array.from(new Set(Object.values(ROLE_PERMISSIONS).flat()));
    const actual = AVAILABLE_PERMISSIONS.map((p) => p.permission);
    // Mesmo conjunto, mesmo tamanho (nenhuma permissão órfã nem inventada).
    expect(actual.sort()).toEqual(expected.sort());
    // Vocabulário legado que divergia do runtime (view/edit/manage/register) não pode existir.
    expect(actual).not.toContain('jobs:view');
    expect(actual).not.toContain('jobs:edit');
    expect(actual).not.toContain('production:view');
    expect(actual).not.toContain('operators:manage');
    expect(actual).not.toContain('settings:manage');
  });
});