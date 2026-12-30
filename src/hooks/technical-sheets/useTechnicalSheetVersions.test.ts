import { describe, it, expect, vi, beforeEach } from 'vitest';
import { diffSheetFields, RESTORABLE_SHEET_FIELDS } from './useTechnicalSheetVersions';

describe('diffSheetFields', () => {
  it('não acusa diferença entre conteúdos iguais', () => {
    const data = { title: 'Ficha A', machine_settings: { temp: 180 } };
    expect(diffSheetFields(data, { ...data })).toEqual([]);
  });

  it('aponta só os campos de conteúdo que mudaram', () => {
    const atual = { title: 'Ficha A', description: 'nova', machine_settings: { temp: 180 } };
    const versao = { title: 'Ficha A', description: 'antiga', machine_settings: { temp: 200 } };
    expect(diffSheetFields(versao, atual)).toEqual(['description', 'machine_settings']);
  });

  it('trata ausente e nulo como o mesmo valor', () => {
    expect(diffSheetFields({ description: null }, {})).toEqual([]);
  });

  it('não compara campos fora da lista restaurável (status não é restaurado)', () => {
    expect(RESTORABLE_SHEET_FIELDS).not.toContain('status');
    expect(diffSheetFields({ status: 'draft' }, { status: 'published' })).toEqual([]);
  });
});

const update = vi.fn();
const eq = vi.fn();
const select = vi.fn();
const order = vi.fn();
const selectEq = vi.fn();
const inFn = vi.fn();
const getUser = vi.fn();
const from = vi.fn();
const invalidateQueries = vi.fn();
const toast = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => from(table),
    auth: { getUser: () => getUser() },
  },
}));

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: Record<string, unknown>) => ({ options }),
  useMutation: (options: Record<string, unknown>) => options,
  useQueryClient: () => ({ invalidateQueries }),
}));

describe('useTechnicalSheetVersions', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    eq.mockReturnValue({ error: null });
    update.mockReturnValue({ eq });
    order.mockResolvedValue({
      data: [
        { id: 'v2', version_number: 2, created_at: '2026-12-01T10:00:00Z', created_by: 'user-1', data: { title: 'Nova', description: 'b' } },
        { id: 'v1', version_number: 1, created_at: '2026-11-01T10:00:00Z', created_by: null, data: { title: 'Nova', description: 'a' } },
      ],
      error: null,
    });
    selectEq.mockReturnValue({ order });
    select.mockReturnValue({ eq: selectEq });
    inFn.mockResolvedValue({ data: [{ id: 'user-1', full_name: 'Ana Coordenadora', avatar_url: null }], error: null });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') return { select: () => ({ in: inFn }) };
      if (table === 'technical_sheets') return { update };
      return { select };
    });
  });

  it('lê as versões da ficha, resolve o autor em profiles e marca a mais nova como atual', async () => {
    const { useTechnicalSheetVersions } = await import('./useTechnicalSheetVersions');
    const { options } = useTechnicalSheetVersions('sheet-1') as unknown as { options: { queryFn: () => Promise<unknown[]> } };

    const versions = (await options.queryFn()) as Array<Record<string, unknown>>;

    expect(from).toHaveBeenCalledWith('technical_sheet_versions');
    expect(select).toHaveBeenCalledWith('id, version_number, created_at, created_by, data');
    expect(order).toHaveBeenCalledWith('version_number', { ascending: false });
    expect(versions).toHaveLength(2);
    expect(versions[0]).toMatchObject({ versionNumber: 2, isCurrent: true, authorName: 'Ana Coordenadora', changedFields: [] });
    expect(versions[1]).toMatchObject({ versionNumber: 1, isCurrent: false, authorName: null, changedFields: ['description'] });
  });

  it('não consulta o banco sem ficha selecionada', async () => {
    const { useTechnicalSheetVersions } = await import('./useTechnicalSheetVersions');
    const { options } = useTechnicalSheetVersions(null) as unknown as { options: { queryFn: () => Promise<unknown[]>; enabled: boolean } };

    await expect(options.queryFn()).resolves.toEqual([]);
    expect(options.enabled).toBe(false);
    expect(from).not.toHaveBeenCalled();
  });
});

describe('useRestoreTechnicalSheetVersion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'user-9' } } });
    eq.mockReturnValue({ error: null });
    update.mockReturnValue({ eq });
    from.mockImplementation((table: string) => (table === 'technical_sheets' ? { update } : { select }));
  });

  const version = {
    id: 'v1',
    versionNumber: 1,
    createdAt: null,
    authorName: null,
    authorAvatarUrl: null,
    isCurrent: false,
    changedFields: [],
    data: { title: 'Antiga', description: null, status: 'published', view_count: 42, id: 'sheet-1' } as Record<string, unknown>,
  };

  it('grava só os campos de conteúdo da versão, nunca status, contador ou id', async () => {
    const { useRestoreTechnicalSheetVersion } = await import('./useTechnicalSheetVersions');
    const mutation = useRestoreTechnicalSheetVersion() as unknown as {
      mutationFn: (v: { sheetId: string; version: typeof version }) => Promise<void>;
    };

    await mutation.mutationFn({ sheetId: 'sheet-1', version });

    expect(from).toHaveBeenCalledWith('technical_sheets');
    const payload = update.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toEqual({ title: 'Antiga', description: null, updated_by: 'user-9' });
    expect(payload).not.toHaveProperty('status');
    expect(payload).not.toHaveProperty('view_count');
    expect(payload).not.toHaveProperty('id');
    expect(eq).toHaveBeenCalledWith('id', 'sheet-1');
  });

  it('recusa versão sem conteúdo restaurável em vez de gravar vazio', async () => {
    const { useRestoreTechnicalSheetVersion } = await import('./useTechnicalSheetVersions');
    const mutation = useRestoreTechnicalSheetVersion() as unknown as {
      mutationFn: (v: { sheetId: string; version: typeof version }) => Promise<void>;
    };

    await expect(
      mutation.mutationFn({ sheetId: 'sheet-1', version: { ...version, data: { status: 'draft' } } }),
    ).rejects.toThrow('conteúdo restaurável');
    expect(update).not.toHaveBeenCalled();
  });

  it('propaga o erro do banco quando a policy recusa a gravação', async () => {
    const { useRestoreTechnicalSheetVersion } = await import('./useTechnicalSheetVersions');
    eq.mockReturnValue({ error: { message: 'permission denied for table technical_sheets' } });
    const mutation = useRestoreTechnicalSheetVersion() as unknown as {
      mutationFn: (v: { sheetId: string; version: typeof version }) => Promise<void>;
    };

    await expect(mutation.mutationFn({ sheetId: 'sheet-1', version })).rejects.toMatchObject({
      message: 'permission denied for table technical_sheets',
    });
  });

  it('invalida ficha, versões e log de alterações depois de restaurar', async () => {
    const { useRestoreTechnicalSheetVersion } = await import('./useTechnicalSheetVersions');
    const mutation = useRestoreTechnicalSheetVersion() as unknown as {
      onSuccess: (r: unknown, v: { sheetId: string; version: typeof version }) => void;
    };

    mutation.onSuccess(undefined, { sheetId: 'sheet-1', version });

    const keys = invalidateQueries.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown[] }).queryKey));
    expect(keys).toContain(JSON.stringify(['technical-sheet-versions', 'sheet-1']));
    expect(keys).toContain(JSON.stringify(['technical-sheet-audit', 'sheet-1']));
    expect(keys).toContain(JSON.stringify(['technical-sheet']));
    expect(toast).toHaveBeenCalled();
  });
});
