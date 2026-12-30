import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const from = vi.fn();
const updateSpy = vi.fn();
const versionsSelect: string[] = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => from(...args),
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { toast } from 'sonner';
import {
  useTechnicalSheetVersions,
  useRestoreTechnicalSheetVersion,
  type TechnicalSheetVersion,
} from './useTechnicalSheetVersions';

const VERSIONS: TechnicalSheetVersion[] = [
  {
    id: 'v2',
    version_number: 2,
    created_at: '2026-12-02T10:00:00Z',
    created_by: 'user-1',
    data: { title: 'Ficha A', machine_settings: { temperatura: 180 } },
    author: null,
  },
  {
    id: 'v1',
    version_number: 1,
    created_at: '2026-12-01T10:00:00Z',
    created_by: null,
    data: { title: 'Ficha A', machine_settings: { temperatura: 150 } },
    author: null,
  },
];

function makeWrapper(client: QueryClient) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}

function wireTables(
  opts: {
    updateResult?: { data: { id: string } | null; error: null };
    versionsError?: { message: string };
  } = {},
) {
  versionsSelect.length = 0;
  from.mockImplementation((table: string) => {
    if (table === 'technical_sheet_versions') {
      return {
        select: (columns: string) => {
          versionsSelect.push(columns);
          return {
            eq: () => ({
              order: () =>
                Promise.resolve({
                  data: opts.versionsError ? null : VERSIONS,
                  error: opts.versionsError ?? null,
                }),
            }),
          };
        },
      };
    }
    if (table === 'profiles') {
      return {
        select: () => ({
          in: (_col: string, ids: string[]) =>
            Promise.resolve({
              data: ids.map((id) => ({ id, full_name: 'Ana Coord', avatar_url: null })),
              error: null,
            }),
        }),
      };
    }
    if (table === 'technical_sheets') {
      return {
        update: (patch: Record<string, unknown>) => {
          updateSpy(patch);
          return {
            eq: () => ({
              select: () => ({
                maybeSingle: () =>
                  Promise.resolve(opts.updateResult ?? { data: { id: 'sheet-1' }, error: null }),
              }),
            }),
          };
        },
      };
    }
    throw new Error(`tabela inesperada: ${table}`);
  });
}

describe('useTechnicalSheetVersions', () => {
  beforeEach(() => {
    from.mockReset();
    updateSpy.mockReset();
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.error).mockReset();
    wireTables();
  });

  it('lista as versões da ficha com autor resolvido fora do embed', async () => {
    const wrapper = makeWrapper(newClient());
    const { result } = renderHook(() => useTechnicalSheetVersions('sheet-1'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toHaveLength(2);
    expect(result.current.data?.[0].version_number).toBe(2);
    expect(result.current.data?.[0].author?.full_name).toBe('Ana Coord');
    // created_by nulo nao deve virar consulta nem autor inventado.
    expect(result.current.data?.[1].author).toBeNull();
    // Sem ficha selecionada nao ha consulta; com ficha, duas (versoes + perfis).
    expect(from).toHaveBeenCalledWith('technical_sheet_versions');
    expect(from).toHaveBeenCalledWith('profiles');
    // O embed (`profiles:created_by(...)`) cairia em PGRST200: a FK de
    // created_by aponta para auth.users, nao para public.profiles, e o erro
    // derrubaria a lista inteira.
    expect(versionsSelect.length).toBeGreaterThan(0);
    for (const columns of versionsSelect) {
      expect(columns).not.toMatch(/profiles/);
    }
  });

  it('propaga erro de leitura em vez de devolver lista vazia', async () => {
    wireTables({ versionsError: { message: 'permission denied' } });
    const wrapper = makeWrapper(newClient());
    const { result } = renderHook(() => useTechnicalSheetVersions('sheet-1'), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it('não consulta sem ficha selecionada', async () => {
    const wrapper = makeWrapper(newClient());
    renderHook(() => useTechnicalSheetVersions(null), { wrapper });

    await new Promise((r) => setTimeout(r, 10));
    expect(from).not.toHaveBeenCalled();
  });
});

describe('useRestoreTechnicalSheetVersion', () => {
  beforeEach(() => {
    from.mockReset();
    updateSpy.mockReset();
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.error).mockReset();
  });

  it('restaura apenas os campos guardados na versão', async () => {
    wireTables();
    const wrapper = makeWrapper(newClient());
    const { result } = renderHook(() => useRestoreTechnicalSheetVersion(), { wrapper });

    await result.current.mutateAsync({ sheetId: 'sheet-1', version: VERSIONS[1] });

    expect(updateSpy).toHaveBeenCalledWith({
      title: 'Ficha A',
      machine_settings: { temperatura: 150 },
      updated_by: 'user-1',
    });
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith('Registro 1 restaurado.');
  });

  it('não diz que restaurou quando a RLS barra o update (0 linhas, sem erro)', async () => {
    wireTables({ updateResult: { data: null, error: null } });
    const wrapper = makeWrapper(newClient());
    const { result } = renderHook(() => useRestoreTechnicalSheetVersion(), { wrapper });

    await expect(
      result.current.mutateAsync({ sheetId: 'sheet-1', version: VERSIONS[0] }),
    ).rejects.toThrow(/Verifique sua permissão/);

    expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
    expect(vi.mocked(toast.error)).toHaveBeenCalled();
  });

  it('restaura também técnica, categoria, material, máquina e imagens, mas nunca status, contador ou id', async () => {
    wireTables();
    const wrapper = makeWrapper(newClient());
    const { result } = renderHook(() => useRestoreTechnicalSheetVersion(), { wrapper });

    await result.current.mutateAsync({
      sheetId: 'sheet-1',
      version: {
        ...VERSIONS[1],
        data: {
          title: 'Antiga',
          technique_id: 'tec-1',
          product_category_id: 'cat-1',
          material_id: 'mat-1',
          recommended_machine_id: null,
          gold_standard_image_url: 'https://x/ouro.png',
          failure_standard_image_url: 'https://x/falha.png',
          status: 'published',
          view_count: 42,
          id: 'sheet-1',
        },
      },
    });

    expect(updateSpy).toHaveBeenCalledWith({
      title: 'Antiga',
      technique_id: 'tec-1',
      product_category_id: 'cat-1',
      material_id: 'mat-1',
      recommended_machine_id: null,
      gold_standard_image_url: 'https://x/ouro.png',
      failure_standard_image_url: 'https://x/falha.png',
      updated_by: 'user-1',
    });
  });

  it('recusa versão sem conteúdo restaurável em vez de gravar vazio', async () => {
    wireTables();
    const wrapper = makeWrapper(newClient());
    const { result } = renderHook(() => useRestoreTechnicalSheetVersion(), { wrapper });

    await expect(
      result.current.mutateAsync({ sheetId: 'sheet-1', version: { ...VERSIONS[1], data: { status: 'draft' } } }),
    ).rejects.toThrow('não guarda conteúdo');

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('invalida ficha, versões e log de alterações depois de restaurar', async () => {
    wireTables();
    const client = newClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useRestoreTechnicalSheetVersion(), { wrapper: makeWrapper(client) });

    await result.current.mutateAsync({ sheetId: 'sheet-1', version: VERSIONS[1] });

    const keys = invalidate.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown[] }).queryKey));
    expect(keys).toContain(JSON.stringify(['technical-sheet-versions', 'sheet-1']));
    expect(keys).toContain(JSON.stringify(['technical-sheet-audit', 'sheet-1']));
    expect(keys).toContain(JSON.stringify(['technical-sheet']));
  });
});
