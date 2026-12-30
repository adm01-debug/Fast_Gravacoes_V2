import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { createAppError, showErrorToast, showSuccessToast } from '@/lib/errorHandling';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Catalogo de apoio da ficha tecnica (etapa: cadastro de material e categoria).
 * `materials` e `product_categories` tem a policy `Coordinators can manage ...`
 * (ALL, USING/WITH CHECK app_private.has_role(auth.uid(),'coordinator')), mas o
 * front so lia as duas tabelas — material novo dependia de alguem mexer no banco.
 *
 * As duas tabelas tem exatamente id/name/description/created_at/updated_at: nao
 * existe `is_active`, logo a exclusao e DELETE de verdade e pode bater na FK de
 * `technical_sheets` (NO ACTION) — a causa real vai para a tela.
 */

/** Chave da lista no cache — a mesma usada por `useTechnicalSheets`. */
export type SheetCatalogKind = 'materials' | 'product-categories';

type CatalogTable = 'materials' | 'product_categories';

export interface SheetCatalogEntry {
  id: string;
  name: string;
  description: string | null;
}

interface CatalogLabels {
  table: CatalogTable;
  titulo: string;
  singular: string;
  vazio: string;
  emUso: string;
}

const CATALOG: Record<SheetCatalogKind, CatalogLabels> = {
  materials: {
    table: 'materials',
    titulo: 'Gerenciar materiais',
    singular: 'Material',
    vazio: 'Nenhum material cadastrado.',
    emUso: 'há fichas técnicas usando este material',
  },
  'product-categories': {
    table: 'product_categories',
    titulo: 'Gerenciar categorias de produto',
    singular: 'Categoria',
    vazio: 'Nenhuma categoria de produto cadastrada.',
    emUso: 'há fichas técnicas ou ordens de serviço usando esta categoria',
  },
};

export const sheetCatalogLabels = (kind: SheetCatalogKind): CatalogLabels => CATALOG[kind];

/** `23503` = foreign_key_violation: a linha ainda e referenciada. */
const FK_VIOLATION = '23503';

const errorCode = (error: unknown): string | null =>
  typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code ?? '')
    : null;

const SEM_PERMISSAO =
  'Nada foi gravado. Só quem tem o papel de coordenador pode alterar este catálogo.';

type EntryRow = { id: string } | null;
type WriteResult = { data: EntryRow; error: unknown };

const insertRow = (
  table: CatalogTable,
  values: { name: string; description: string | null },
): PromiseLike<WriteResult> =>
  table === 'materials'
    ? supabase.from('materials').insert(values).select('id').maybeSingle()
    : supabase.from('product_categories').insert(values).select('id').maybeSingle();

const updateRow = (
  table: CatalogTable,
  id: string,
  values: { name: string; description: string | null },
): PromiseLike<WriteResult> =>
  table === 'materials'
    ? supabase.from('materials').update(values).eq('id', id).select('id').maybeSingle()
    : supabase.from('product_categories').update(values).eq('id', id).select('id').maybeSingle();

const deleteRow = (table: CatalogTable, id: string): PromiseLike<WriteResult> =>
  table === 'materials'
    ? supabase.from('materials').delete().eq('id', id).select('id').maybeSingle()
    : supabase.from('product_categories').delete().eq('id', id).select('id').maybeSingle();

/**
 * Lista do catalogo sob a mesma queryKey de `useTechnicalSheets`, para o dialogo
 * ter loading/erro proprios e para a invalidacao atingir os selects do editor.
 */
export const useSheetCatalog = (kind: SheetCatalogKind, enabled = true) => {
  const { table } = CATALOG[kind];
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.technicalSheets.catalog(kind),
    queryFn: async () => {
      const { data, error } =
        table === 'materials'
          ? await supabase.from('materials').select('*').order('name')
          : await supabase.from('product_categories').select('*').order('name');
      if (error) throw createAppError(error, { entity: table, operation: 'fetch' });
      return (data || []) as SheetCatalogEntry[];
    },
    enabled,
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

  // As duas tabelas sao publicadas em `supabase_realtime` pela migration
  // 20261208050000_a298. Sem esta assinatura o evento chegava ao banco e morria
  // aqui: quem cadastrava material em outra aba so aparecia no select do editor
  // depois de recarregar a pagina.
  useRealtimeChannel(`sheet-catalog-${kind}`, [{ table }], () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.catalog(kind) });
    queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.all });
  });

  return query;
};

export const useSheetCatalogMutations = (kind: SheetCatalogKind) => {
  const queryClient = useQueryClient();
  const { table, singular, emUso } = CATALOG[kind];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.catalog(kind) });
    queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.all });
  };

  const createEntry = useMutation({
    mutationFn: async ({ name, description }: { name: string; description?: string }) => {
      const nome = name.trim();
      if (!nome) throw new Error('Informe o nome.');
      // INSERT barrado pela WITH CHECK volta como erro (42501); UPDATE/DELETE
      // barrado pela USING volta 204 sem linha — por isso o `.select('id')`.
      const { data, error } = await insertRow(table, {
        name: nome,
        description: description?.trim() ? description.trim() : null,
      });
      if (error) throw error;
      if (!data) throw new Error(SEM_PERMISSAO);
      return data.id;
    },
    onSuccess: () => {
      invalidate();
      showSuccessToast(`${singular} cadastrado.`);
    },
    onError: (error: unknown) => {
      showErrorToast(error, error instanceof Error ? error.message : undefined);
    },
  });

  const renameEntry = useMutation({
    mutationFn: async ({
      id,
      name,
      description,
    }: {
      id: string;
      name: string;
      description?: string;
    }) => {
      const nome = name.trim();
      if (!nome) throw new Error('Informe o nome.');
      const { data, error } = await updateRow(table, id, {
        name: nome,
        description: description?.trim() ? description.trim() : null,
      });
      if (error) throw error;
      if (!data) throw new Error(SEM_PERMISSAO);
      return data.id;
    },
    onSuccess: () => {
      invalidate();
      showSuccessToast(`${singular} atualizado.`);
    },
    onError: (error: unknown) => {
      showErrorToast(error, error instanceof Error ? error.message : undefined);
    },
  });

  const deleteEntry = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { data, error } = await deleteRow(table, id);
      if (error) {
        if (errorCode(error) === FK_VIOLATION) {
          throw new Error(`Não é possível excluir "${name}": ${emUso}.`);
        }
        throw error;
      }
      if (!data) throw new Error(SEM_PERMISSAO);
      return data.id;
    },
    onSuccess: () => {
      invalidate();
      showSuccessToast(`${singular} excluído.`);
    },
    onError: (error: unknown) => {
      showErrorToast(error, error instanceof Error ? error.message : undefined);
    },
  });

  return { createEntry, renameEntry, deleteEntry };
};
