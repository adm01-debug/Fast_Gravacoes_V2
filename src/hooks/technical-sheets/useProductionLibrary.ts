import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { createAppError, showErrorToast, showSuccessToast } from '@/lib/errorHandling';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';
import type { MachineSettingProfile, ProductionInk, SheetProductionParams } from './productionParams';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Biblioteca de producao do Fast (RB-081 / DD-37): tintas e configuracoes de
 * maquina, e o salvamento dos parametros estruturados da ficha tecnica.
 *
 * As tabelas e colunas novas vem da migration
 * 20261206210000_rb081_ficha_parametros_e_biblioteca.sql e ainda nao estao no
 * `types.ts` gerado; o acesso passa por um handle tipado localmente (mesmo
 * padrao de src/features/packaging/services/packagingService.ts).
 *
 * Policies: todo papel ativo le; so `coordinator` grava (INSERT/UPDATE). Nao ha
 * DELETE: desativar e `is_active = false`, para a ficha que aponta para a tinta
 * continuar mostrando o que foi usado.
 */

type Row = { id: string } | null;
type WriteResult = { data: Row; error: unknown };
type ListResult = { data: unknown[] | null; error: unknown };

type WriteBuilder = {
  eq: (col: string, val: unknown) => WriteBuilder;
  select: (cols: string) => { maybeSingle: () => PromiseLike<WriteResult> };
};
type ListBuilder = {
  order: (col: string, opts?: { ascending?: boolean }) => PromiseLike<ListResult>;
};
type LibraryDb = {
  from: (table: string) => {
    select: (cols: string) => ListBuilder;
    insert: (values: Record<string, unknown>) => WriteBuilder;
    update: (values: Record<string, unknown>) => WriteBuilder;
  };
};
const db = supabase as unknown as LibraryDb;

export const PRODUCTION_INKS_KEY = queryKeys.technicalSheets.productionInks;
export const MACHINE_PROFILES_KEY = queryKeys.technicalSheets.machineProfiles;

export const SEM_PERMISSAO_BIBLIOTECA =
  'Nada foi gravado. Só quem tem o papel de coordenador pode alterar a biblioteca e a ficha técnica.';

const listar = async <T,>(table: string): Promise<T[]> => {
  const { data, error } = await db.from(table).select('*').order('name');
  if (error) throw createAppError(error, { entity: table, operation: 'fetch' });
  return (data || []) as T[];
};

export const useProductionInks = (enabled = true) =>
  useQuery({
    queryKey: PRODUCTION_INKS_KEY,
    queryFn: () => listar<ProductionInk>('production_inks'),
    enabled,
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

export const useMachineSettingProfiles = (enabled = true) =>
  useQuery({
    queryKey: MACHINE_PROFILES_KEY,
    queryFn: () => listar<MachineSettingProfile>('machine_setting_profiles'),
    enabled,
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

/**
 * INSERT barrado pela WITH CHECK volta erro (42501); UPDATE barrado pela USING
 * volta 204 sem linha — por isso `.select('id')` e a checagem de linha.
 */
const gravar = async (
  table: string,
  values: Record<string, unknown>,
  id?: string,
): Promise<string> => {
  const builder = id ? db.from(table).update(values).eq('id', id) : db.from(table).insert(values);
  const { data, error } = await builder.select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(SEM_PERMISSAO_BIBLIOTECA);
  return data.id;
};

const avisarErro = (error: unknown) =>
  showErrorToast(error, error instanceof Error ? error.message : undefined);

type InkInput = Pick<ProductionInk, 'ink_type' | 'brand' | 'name' | 'notes'>;
type ProfileInput = Omit<MachineSettingProfile, 'id' | 'is_active'>;

export const useProductionLibraryMutations = () => {
  const queryClient = useQueryClient();

  const saveInk = useMutation({
    mutationFn: ({ id, values }: { id?: string; values: InkInput }) =>
      gravar('production_inks', values as unknown as Record<string, unknown>, id),
    onSuccess: (_id, vars) => {
      queryClient.invalidateQueries({ queryKey: PRODUCTION_INKS_KEY });
      showSuccessToast(vars.id ? 'Tinta atualizada.' : 'Tinta cadastrada.');
    },
    onError: avisarErro,
  });

  const setInkActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      gravar('production_inks', { is_active: active }, id),
    onSuccess: (_id, vars) => {
      queryClient.invalidateQueries({ queryKey: PRODUCTION_INKS_KEY });
      showSuccessToast(vars.active ? 'Tinta reativada.' : 'Tinta desativada.');
    },
    onError: avisarErro,
  });

  const saveProfile = useMutation({
    mutationFn: ({ id, values }: { id?: string; values: ProfileInput }) =>
      gravar('machine_setting_profiles', values as unknown as Record<string, unknown>, id),
    onSuccess: (_id, vars) => {
      queryClient.invalidateQueries({ queryKey: MACHINE_PROFILES_KEY });
      showSuccessToast(vars.id ? 'Configuração atualizada.' : 'Configuração cadastrada.');
    },
    onError: avisarErro,
  });

  const setProfileActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      gravar('machine_setting_profiles', { is_active: active }, id),
    onSuccess: (_id, vars) => {
      queryClient.invalidateQueries({ queryKey: MACHINE_PROFILES_KEY });
      showSuccessToast(vars.active ? 'Configuração reativada.' : 'Configuração desativada.');
    },
    onError: avisarErro,
  });

  return { saveInk, setInkActive, saveProfile, setProfileActive };
};

/** Grava os parametros estruturados numa ficha existente. */
export const useSaveSheetProductionParams = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sheetId, params }: { sheetId: string; params: SheetProductionParams }) => {
      const { data: userData } = await supabase.auth.getUser();
      return gravar(
        'technical_sheets',
        { ...params, updated_by: userData.user?.id ?? null },
        sheetId,
      );
    },
    onSuccess: (_id, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.detail(vars.sheetId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.jobSheets });
      showSuccessToast('Parâmetros da ficha gravados.');
    },
    onError: avisarErro,
  });
};
