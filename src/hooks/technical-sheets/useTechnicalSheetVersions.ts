import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { createAppError } from '@/lib/errorHandling';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';
import type { Database } from '@/integrations/supabase/types';
import { queryKeys } from '@/lib/queryKeys';

type TechnicalSheetsUpdate = Database['public']['Tables']['technical_sheets']['Update'];

/**
 * Campos que a versao guarda e que o restore reescreve.
 *
 * O trigger `on_technical_sheet_save` grava `row_to_json(NEW)::jsonb` da linha
 * de `public.technical_sheets`, logo passos (`technical_sheet_steps`) e
 * materiais (`technical_sheet_materials`) NAO estao no snapshot e nao podem ser
 * comparados nem restaurados por aqui. Identificadores, contadores,
 * `version`/`view_count` e `status` ficam de fora de proposito: restaurar
 * conteudo nao deve publicar nem despublicar a ficha. Ja as referencias de
 * conteudo (`technique_id`, `material_id`, `recommended_machine_id`) e as
 * imagens de referencia entram: voltar a versao antiga inclui voltar a tecnica.
 */
export const VERSION_FIELDS = [
  { key: 'title', label: 'Título' },
  { key: 'description', label: 'Descrição' },
  { key: 'technique_id', label: 'Técnica' },
  { key: 'product_category_id', label: 'Categoria do produto' },
  { key: 'material_id', label: 'Material' },
  { key: 'recommended_machine_id', label: 'Máquina recomendada' },
  { key: 'estimated_time_minutes', label: 'Tempo estimado (min)' },
  { key: 'machine_settings', label: 'Parâmetros da máquina' },
  { key: 'settings_ranges', label: 'Faixas dos parâmetros' },
  { key: 'quality_checklist', label: 'Checklist de qualidade' },
  { key: 'consumables', label: 'Consumíveis' },
  { key: 'ink_specifications', label: 'Especificação de tinta' },
  { key: 'tooling_specifications', label: 'Especificação de ferramental' },
  { key: 'gap_specifications', label: 'Especificação de gap' },
  { key: 'quality_requirements', label: 'Requisitos de qualidade' },
  { key: 'setup_instructions', label: 'Instruções de setup' },
  { key: 'challenges_notes', label: 'Dificuldades e notas' },
  { key: 'failure_scenarios', label: 'Cenários de falha' },
  { key: 'gold_standard_image_url', label: 'Imagem padrão-ouro' },
  { key: 'failure_standard_image_url', label: 'Imagem de falha' },
] as const;

export interface TechnicalSheetVersionAuthor {
  full_name: string | null;
  avatar_url: string | null;
}

export interface TechnicalSheetVersion {
  id: string;
  version_number: number;
  created_at: string;
  created_by: string | null;
  data: Record<string, unknown>;
  author: TechnicalSheetVersionAuthor | null;
}

/**
 * Rotulo do autor. `created_by` nulo = gravado sem sessao (SQL/service role).
 * Com `created_by` e sem perfil legivel (a policy de `profiles` devolve so a
 * propria linha para operador) nao se pode dizer "Sistema": isso atribuiria a
 * mudanca de uma pessoa ao sistema.
 */
export function versionAuthorLabel(version: Pick<TechnicalSheetVersion, 'author' | 'created_by'>): string {
  if (version.author?.full_name) return version.author.full_name;
  return version.created_by ? 'Autor não identificado' : 'Sistema';
}

/**
 * Versao da ficha (o selo `v{n}` do cabecalho) guardada no snapshot. E um numero
 * diferente de `version_number`: `tr_increment_tech_sheet_version` so incrementa
 * `technical_sheets.version` quando muda um dos campos vigiados (title,
 * machine_settings, settings_ranges, ink/tooling/gap_specifications,
 * challenges_notes, failure_scenarios, quality_requirements, gifts_product_id,
 * ink_id, machine_setting_profile_id e os campos de tela/rodo/cura), enquanto
 * `on_technical_sheet_save` grava um registro a cada salvamento.
 *
 * `technical_sheets.version` e nullable e o cabecalho mostra
 * `v{sheet.version || '1'}` (`TechnicalSheetHeader.tsx:88`): snapshot com
 * `version` nulo (ou 0) e a mesma ficha "v1" que o cabecalho exibe, senao o selo
 * nao casaria com a lista. Snapshot antigo, sem a chave, devolve null: a versao
 * da ficha ali e desconhecida, nao 1.
 */
export function versionSheetNumber(version: Pick<TechnicalSheetVersion, 'data'>): number | null {
  const raw = version.data.version;
  if (raw === null) return 1;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw || 1;
  if (typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))) return Number(raw) || 1;
  return null;
}

/**
 * Rotulo da linha do historico. O numero da versao conta os salvamentos e nao e
 * o selo do cabecalho: quando o snapshot guarda a versao da ficha, o selo vai
 * junto, como `ficha v{n}`, para o operador nao procurar um `v` que nao existe.
 */
export function versionRecordLabel(version: Pick<TechnicalSheetVersion, 'version_number' | 'data'>): string {
  const sheetVersion = versionSheetNumber(version);
  return sheetVersion === null
    ? `Versão ${version.version_number}`
    : `Versão ${version.version_number} · ficha v${sheetVersion}`;
}

export interface VersionFieldDiff {
  key: string;
  label: string;
  before: string;
  after: string;
}

/** Texto legivel do valor guardado no snapshot (jsonb aceita objeto e lista). */
export function formatVersionValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value, null, 2);
}

/**
 * Campos em que a versao difere do estado informado (normalmente a ficha atual).
 * Compara pelo texto formatado para nao marcar diferenca entre `null` e `''`.
 */
export function diffVersionFields(
  versionData: Record<string, unknown>,
  current: Record<string, unknown>,
): VersionFieldDiff[] {
  return VERSION_FIELDS.map((field) => ({
    key: field.key,
    label: field.label,
    before: formatVersionValue(versionData[field.key]),
    after: formatVersionValue(current[field.key]),
  })).filter((diff) => diff.before !== diff.after);
}

export const useTechnicalSheetVersions = (sheetId: string | null) => {
  return useQuery({
    queryKey: queryKeys.technicalSheets.versionsOf(sheetId),
    queryFn: async (): Promise<TechnicalSheetVersion[]> => {
      if (!sheetId) return [];
      try {
        const { data, error } = await supabase
          .from('technical_sheet_versions')
          .select('id, version_number, data, created_by, created_at')
          .eq('sheet_id', sheetId)
          .order('version_number', { ascending: false });

        if (error) throw error;
        const rows = data ?? [];

        // `created_by` referencia auth.users, nao public.profiles: sem FK
        // declarada o embed do PostgREST devolve PGRST200 e derruba a lista
        // inteira. Consulta separada e juncao em memoria.
        const authorIds = [...new Set(rows.map((row) => row.created_by).filter((id): id is string => !!id))];
        const authors = new Map<string, TechnicalSheetVersionAuthor>();
        if (authorIds.length > 0) {
          // Nome do autor e acessorio: a policy de `profiles` devolve so as
          // linhas visiveis (operador ve apenas a propria). Falha aqui nao
          // derruba a lista de versoes - a versao aparece sem autor.
          const { data: profiles } = await supabase
            .from('profiles')
            .select('id, full_name, avatar_url')
            .in('id', authorIds);
          for (const profile of profiles ?? []) {
            authors.set(profile.id, { full_name: profile.full_name, avatar_url: profile.avatar_url });
          }
        }

        return rows.map((row) => ({
          id: row.id,
          version_number: row.version_number,
          created_at: row.created_at,
          created_by: row.created_by,
          data: (row.data ?? {}) as Record<string, unknown>,
          author: row.created_by ? authors.get(row.created_by) ?? null : null,
        }));
      } catch (error) {
        throw createAppError(error, { entity: 'technical_sheet_versions', operation: 'fetch' });
      }
    },
    enabled: !!sheetId,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });
};

/**
 * Restaura os campos de uma versao na ficha. O proprio UPDATE dispara
 * `on_technical_sheet_save` outra vez, ou seja gera uma nova versao em vez de
 * apagar historico (forward-only). Vive aqui, e nao em
 * `useTechnicalSheetMutations`, para nao mexer no update de ficha existente.
 */
export const useRestoreTechnicalSheetVersion = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sheetId, version }: { sheetId: string; version: TechnicalSheetVersion }) => {
      const keys = VERSION_FIELDS.filter((field) => field.key in version.data);
      if (keys.length === 0) {
        throw new Error('A versão selecionada não guarda conteúdo da ficha.');
      }
      const patch = Object.fromEntries(
        keys.map((field) => [field.key, version.data[field.key] ?? null]),
      ) as TechnicalSheetsUpdate;

      const { data: userData } = await supabase.auth.getUser();

      // UPDATE barrado pela policy volta 204 sem erro e sem linha: confere a
      // linha afetada antes de dizer que restaurou (escrita em
      // technical_sheets exige o papel coordinator).
      const { data, error } = await supabase
        .from('technical_sheets')
        .update({ ...patch, updated_by: userData.user?.id ?? null })
        .eq('id', sheetId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        throw new Error('Nenhuma ficha foi alterada. Verifique sua permissão (coordenador).');
      }
      return data.id;
    },
    onSuccess: (_id, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.details });
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.versionsOf(variables.sheetId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.auditOf(variables.sheetId) });
      toast.success(`Versão ${variables.version.version_number} restaurada.`);
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : createAppError(error).message);
    },
  });
};
