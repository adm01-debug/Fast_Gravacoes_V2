import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useRolePermissions } from './useRolePermissions';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

const mockFrom = supabase.from as ReturnType<typeof vi.fn>;

type QueryResult = { data: unknown; error: unknown };

// Chain "thenable": qualquer método devolve a própria cadeia e o await
// resolve o resultado configurado, o que cobre tanto o select da leitura
// quanto o delete().match().select() da revogação.
function makeChain(result: QueryResult) {
  const chain: Record<string, unknown> = {
    then: (resolve: (value: QueryResult) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const method of ['select', 'eq', 'delete', 'insert', 'upsert', 'update', 'match']) {
    chain[method] = vi.fn(() => chain);
  }
  return chain;
}

function queueResults(...results: QueryResult[]) {
  for (const result of results) {
    mockFrom.mockReturnValueOnce(makeChain(result) as never);
  }
  mockFrom.mockReturnValue(makeChain({ data: [], error: null }) as never);
}

describe('useRolePermissions - revogação de permissão de papel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('nao confirma a revogacao quando a RLS barra o update (0 linhas, sem erro)', async () => {
    // 1ª chamada: leitura inicial. 2ª: delete barrado pela policy
    // "Coordinators can manage permissions" — PostgREST devolve 204 com 0
    // linhas e sem erro.
    queueResults(
      { data: [{ permission: 'jobs:read' }], error: null },
      { data: [], error: null },
    );

    const { result } = renderHook(() => useRolePermissions('operator'));

    await waitFor(() => {
      expect(result.current.permissions).toContain('jobs:read');
    });

    await act(async () => {
      await result.current.togglePermission('operator', 'jobs:read');
    });

    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Nenhuma permissão foi revogada'),
      expect.anything(),
    );
    // A permissão continua valendo no banco, então a tela não pode escondê-la.
    expect(result.current.permissions).toContain('jobs:read');
  });

  it('confirma a revogacao quando o update devolve a linha alterada', async () => {
    queueResults(
      { data: [{ permission: 'jobs:read' }], error: null },
      { data: [{ permission: 'jobs:read' }], error: null },
    );

    const { result } = renderHook(() => useRolePermissions('operator'));

    await waitFor(() => {
      expect(result.current.permissions).toContain('jobs:read');
    });

    await act(async () => {
      await result.current.togglePermission('operator', 'jobs:read');
    });

    expect(toast.success).toHaveBeenCalledWith('Permissão atualizada');
    expect(result.current.permissions).not.toContain('jobs:read');
  });
  it('conceder permissao usa upsert com is_granted=true (a linha revogada continua no banco)', async () => {
    // Leitura inicial: papel sem a permissao. Depois, o upsert devolve a linha.
    queueResults(
      { data: [], error: null },
      { data: [{ permission: 'jobs:read' }], error: null },
    );

    const { result } = renderHook(() => useRolePermissions('operator'));
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.togglePermission('operator', 'jobs:read');
    });

    const chain = mockFrom.mock.results[1].value as Record<string, { mock: { calls: unknown[][] } }>;
    expect(chain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'operator', permission: 'jobs:read', is_granted: true }),
      { onConflict: 'role,permission' },
    );
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('atualizada'));
    expect(result.current.permissions).toContain('jobs:read');
  });

  it('nao confirma a concessao quando o upsert volta sem linha (RLS barrou)', async () => {
    queueResults(
      { data: [], error: null },
      { data: [], error: null },
    );

    const { result } = renderHook(() => useRolePermissions('operator'));
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.togglePermission('operator', 'jobs:read');
    });

    expect(toast.success).not.toHaveBeenCalled();
    expect(result.current.permissions).not.toContain('jobs:read');
  });
});
