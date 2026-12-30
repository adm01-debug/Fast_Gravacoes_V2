import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), auth: { getUser: vi.fn() } },
}));

import {
  SEM_PERMISSAO_BIBLIOTECA,
  useProductionLibraryMutations,
  useSaveSheetProductionParams,
} from './useProductionLibrary';
import { EMPTY_SHEET_PARAMS } from './productionParams';
import { supabase } from '@/integrations/supabase/client';

const from = supabase.from as unknown as ReturnType<typeof vi.fn>;
const getUser = supabase.auth.getUser as unknown as ReturnType<typeof vi.fn>;

const ID = '3f1c9a0e-8b2d-4c7e-9a1f-2b3c4d5e6f70';

function mockEscrita(resposta: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn().mockResolvedValue(resposta);
  const select = vi.fn(() => ({ maybeSingle }));
  const eq = vi.fn(() => ({ select, eq }));
  const insert = vi.fn(() => ({ select, eq }));
  const update = vi.fn(() => ({ select, eq }));
  from.mockReturnValue({ insert, update });
  return { insert, update, eq };
}

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  from.mockReset();
  getUser.mockResolvedValue({ data: { user: { id: 'u-1' } } });
});

describe('useProductionLibraryMutations', () => {
  it('cadastra tinta na production_inks', async () => {
    const m = mockEscrita({ data: { id: ID }, error: null });
    const { result } = renderHook(() => useProductionLibraryMutations(), { wrapper: wrapper() });
    await expect(
      result.current.saveInk.mutateAsync({ values: { ink_type: 'uv', brand: 'Saturno', name: 'Preto', notes: null } }),
    ).resolves.toBe(ID);
    expect(from).toHaveBeenCalledWith('production_inks');
    expect(m.insert).toHaveBeenCalledWith({ ink_type: 'uv', brand: 'Saturno', name: 'Preto', notes: null });
  });

  it('desativar barrado pela RLS (sem linha) avisa em vez de fingir sucesso', async () => {
    mockEscrita({ data: null, error: null });
    const { result } = renderHook(() => useProductionLibraryMutations(), { wrapper: wrapper() });
    await expect(result.current.setProfileActive.mutateAsync({ id: ID, active: false })).rejects.toThrow(
      SEM_PERMISSAO_BIBLIOTECA,
    );
  });
});

describe('useSaveSheetProductionParams', () => {
  it('grava os parametros na propria technical_sheets (nao cria outra ficha)', async () => {
    const m = mockEscrita({ data: { id: ID }, error: null });
    const { result } = renderHook(() => useSaveSheetProductionParams(), { wrapper: wrapper() });
    const params = { ...EMPTY_SHEET_PARAMS, coats: 2, squeegee_shore: 70 };
    await expect(result.current.mutateAsync({ sheetId: ID, params })).resolves.toBe(ID);
    expect(from).toHaveBeenCalledWith('technical_sheets');
    expect(m.update).toHaveBeenCalledWith({ ...params, updated_by: 'u-1' });
    expect(m.eq).toHaveBeenCalledWith('id', ID);
  });
});
