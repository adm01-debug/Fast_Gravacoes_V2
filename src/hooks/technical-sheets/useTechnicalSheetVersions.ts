import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { createAppError } from '@/lib/errorHandling';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';
import type { Database } from '@/integrations/supabase/types';
import { fetchSheetAuthors } from './sheetAuthors';

type SheetUpdate = Database['public']['Tables']['technical_sheets']['Update'];

/**
 * O gatilho `on_technical_sheet_save` grava `row_to_json(NEW)` em
 * `technical_sheet_versions` a cada insert/update da ficha. Restaurar devolve o
 * conteudo destes campos; `status` fica de fora de proposito, para que restaurar
 * conteudo nunca publique nem despublique uma ficha.
 */
export const RESTORABLE_SHEET_FIELDS = [
  'title',
  'description',
  'technique_id',
  'product_category_id',
  'material_id',
  'recommended_machine_id',
  'estimated_time_minutes',
  'machine_settings',
  'settings_ranges',
  'consumables',
  'quality_checklist',
  'ink_specifications',
  'tooling_specifications',
  'gap_specifications',
  'setup_instructions',
  'challenges_notes',
  'failure_scenarios',
  'quality_requirements',
  'gold_standard_image_url',
  'failure_standard_image_url',
] as const;

export type RestorableSheetField = (typeof RESTORABLE_SHEET_FIELDS)[number];

export const SHEET_FIELD_LABELS: Record<RestorableSheetField, string> = {
  title: 'Título',
  description: 'Descrição',
  technique_id: 'Técnica',
  product_category_id: 'Categoria do produto',
  material_id: 'Material',
  recommended_machine_id: 'Máquina recomendada',
  estimated_time_minutes: 'Tempo estimado',
  machine_settings: 'Parâmetros da máquina',
  settings_ranges: 'Faixas de parâmetro',
  consumables: 'Insumos',
  quality_checklist: 'Checklist de qualidade',
  ink_specifications: 'Especificação de tinta',
  tooling_specifications: 'Especificação de ferramental',
  gap_specifications: 'Especificação de gap',
  setup_instructions: 'Instruções de setup',
  challenges_notes: 'Observações e desafios',
  failure_scenarios: 'Cenários de falha',
  quality_requirements: 'Requisitos de qualidade',
  gold_standard_image_url: 'Imagem padrão-ouro',
  failure_standard_image_url: 'Imagem de falha',
};

export interface TechnicalSheetVersion {
  id: string;
  versionNumber: number;
  createdAt: string | null;
  authorName: string | null;
  authorAvatarUrl: string | null;
  data: Record<string, unknown>;
  isCurrent: boolean;
  changedFields: RestorableSheetField[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Campos de conteudo em que a versao difere do conteudo atual da ficha. */
export function diffSheetFields(
  version: Record<string, unknown>,
  current: Record<string, unknown>,
): RestorableSheetField[] {
  return RESTORABLE_SHEET_FIELDS.filter(
    (field) => JSON.stringify(version[field] ?? null) !== JSON.stringify(current[field] ?? null),
  );
}

export const useTechnicalSheetVersions = (sheetId: string | null) => {
  return useQuery({
    queryKey: ['technical-sheet-versions', sheetId],
    queryFn: async (): Promise<TechnicalSheetVersion[]> => {
      if (!sheetId) return [];

      const { data, error } = await supabase
        .from('technical_sheet_versions')
        .select('id, version_number, created_at, created_by, data')
        .eq('sheet_id', sheetId)
        .order('version_number', { ascending: false });

      if (error) throw createAppError(error, { scope: 'technical-sheet-versions', sheetId });

      const rows = data ?? [];
      const authors = await fetchSheetAuthors(rows.map((row) => row.created_by));
      // A versao de maior numero e o conteudo que esta na ficha hoje: todo save gera versao.
      const currentData = asRecord(rows[0]?.data);

      return rows.map((row, index) => {
        const author = row.created_by ? authors.get(row.created_by) : undefined;
        const versionData = asRecord(row.data);
        return {
          id: row.id,
          versionNumber: row.version_number,
          createdAt: row.created_at,
          authorName: author?.name ?? null,
          authorAvatarUrl: author?.avatarUrl ?? null,
          data: versionData,
          isCurrent: index === 0,
          changedFields: index === 0 ? [] : diffSheetFields(versionData, currentData),
        };
      });
    },
    enabled: Boolean(sheetId),
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });
};

export const useRestoreTechnicalSheetVersion = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sheetId, version }: { sheetId: string; version: TechnicalSheetVersion }) => {
      const payload = RESTORABLE_SHEET_FIELDS.reduce<Record<string, unknown>>((acc, field) => {
        if (field in version.data) acc[field] = version.data[field] ?? null;
        return acc;
      }, {});

      if (Object.keys(payload).length === 0) {
        throw new Error('A versão selecionada não guardou conteúdo restaurável.');
      }

      const { data: userData } = await supabase.auth.getUser();
      payload.updated_by = userData.user?.id ?? null;

      const { error } = await supabase
        .from('technical_sheets')
        .update(payload as unknown as SheetUpdate)
        .eq('id', sheetId);

      if (error) throw error;
    },
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ['technical-sheets'] });
      queryClient.invalidateQueries({ queryKey: ['technical-sheet'] });
      queryClient.invalidateQueries({ queryKey: ['technical-sheet-versions', variables.sheetId] });
      queryClient.invalidateQueries({ queryKey: ['technical-sheet-audit', variables.sheetId] });
      toast({
        title: `Versão ${variables.version.versionNumber} restaurada`,
        description: 'O conteúdo voltou ao da versão escolhida. O estado de homologação não mudou.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Não foi possível restaurar a versão',
        description: createAppError(error).message,
        variant: 'destructive',
      });
    },
  });
};
