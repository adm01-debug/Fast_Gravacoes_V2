import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { createAppError, showErrorToast, showSuccessToast } from '@/lib/errorHandling';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';
import type { TechnicalSheetWithParams } from './productionParams';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Ficha tecnica ligada a OS (RB-081): `jobs.technical_sheet_id`, criada na
 * migration 20261206210000_rb081_ficha_parametros_e_biblioteca.sql (fora do
 * `types.ts` gerado — handle tipado localmente).
 *
 * O banco trava a ligacao (gatilho `validate_job_technical_sheet`): a ficha tem
 * de ser da tecnica da OS e estar ativa; trocar a tecnica da OS desliga a ficha.
 * Quem grava: coordenador ou gerente (policy de UPDATE de `jobs`).
 */

type Maybe<T> = { data: T | null; error: unknown };
type JobDb = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: unknown) => { maybeSingle: () => PromiseLike<Maybe<Record<string, unknown>>> };
    };
    update: (values: Record<string, unknown>) => {
      eq: (col: string, val: unknown) => {
        select: (cols: string) => { maybeSingle: () => PromiseLike<Maybe<{ id: string }>> };
      };
    };
  };
};
const db = supabase as unknown as JobDb;

export const JOB_TECHNICAL_SHEET_KEY = queryKeys.technicalSheets.jobSheets[0];

export const SEM_PERMISSAO_OS =
  'Nada foi gravado. Só coordenador ou gerente pode ligar a ficha técnica à OS.';

/** Id da ficha ligada a OS e a ficha em si (mesmo desativada, para mostrar o que foi usado). */
export const useJobTechnicalSheet = (jobId: string | null | undefined) =>
  useQuery({
    queryKey: queryKeys.technicalSheets.jobSheet(jobId),
    queryFn: async (): Promise<{ sheetId: string | null; sheet: TechnicalSheetWithParams | null }> => {
      const job = await db.from('jobs').select('technical_sheet_id').eq('id', jobId).maybeSingle();
      if (job.error) throw createAppError(job.error, { entity: 'jobs', operation: 'fetch' });
      const sheetId = (job.data?.technical_sheet_id as string | null | undefined) ?? null;
      if (!sheetId) return { sheetId: null, sheet: null };

      const sheet = await db.from('technical_sheets').select('*').eq('id', sheetId).maybeSingle();
      if (sheet.error) throw createAppError(sheet.error, { entity: 'technical_sheets', operation: 'fetch' });
      // Sem linha = a RLS do operador esconde ficha nao publicada.
      return { sheetId, sheet: (sheet.data as unknown as TechnicalSheetWithParams | null) ?? null };
    },
    enabled: !!jobId,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

export const useLinkJobTechnicalSheet = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ jobId, sheetId }: { jobId: string; sheetId: string | null }) => {
      const { data, error } = await db
        .from('jobs')
        .update({ technical_sheet_id: sheetId })
        .eq('id', jobId)
        .select('id')
        .maybeSingle();
      // A mensagem do gatilho (outra tecnica / ficha desativada) ja vem em PT-BR.
      if (error) throw error;
      if (!data) throw new Error(SEM_PERMISSAO_OS);
      return data.id;
    },
    onSuccess: (_id, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.jobSheet(vars.jobId) });
      showSuccessToast(vars.sheetId ? 'Ficha técnica ligada à OS.' : 'Ficha técnica desligada da OS.');
    },
    onError: (error: unknown) => {
      const mensagem =
        error instanceof Error
          ? error.message
          : typeof error === 'object' && error !== null && 'message' in error
            ? String((error as { message?: unknown }).message ?? '')
            : undefined;
      showErrorToast(error, mensagem || undefined);
    },
  });
};
