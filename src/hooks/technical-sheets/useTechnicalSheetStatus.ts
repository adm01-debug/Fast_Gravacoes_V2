import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { createAppError } from '@/lib/errorHandling';
import { TechnicalSheet } from './technicalSheetsTypes';
import { queryKeys } from '@/lib/queryKeys';

export type TechnicalSheetStatus = TechnicalSheet['status'];

const TITULO_SUCESSO: Record<TechnicalSheetStatus, string> = {
  draft: 'Ficha voltou para rascunho!',
  published: 'Ficha homologada!',
  review_needed: 'Ficha marcada para revisão!',
};

/**
 * Grava o status de publicação da ficha técnica (`technical_sheets.status`).
 *
 * A coluna já tinha os valores de publicação e a visibilidade do operador
 * depende de `status = 'published'`, mas nenhuma tela gravava: toda ficha
 * ficava em rascunho para sempre. Escrita direta aqui — `updateSheet` de
 * `useTechnicalSheetMutations` não é reusado de propósito.
 *
 * Só coordenador consegue gravar (policy "Coordinators can manage technical
 * sheets"); a UI esconde a ação para os outros papéis.
 */
export const useTechnicalSheetStatus = () => {
  const queryClient = useQueryClient();

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: TechnicalSheetStatus }) => {
      const { data: userData } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('technical_sheets')
        .update({ status, updated_by: userData.user?.id })
        .eq('id', id)
        .select('id');

      if (error) throw error;
      // A policy recusa a linha sem devolver erro: o update casa 0 linhas e o
      // sucesso seria mentira — a ficha continuaria em rascunho.
      if (!data?.length) throw new Error('Forbidden: nenhuma linha alterada pela policy.');
    },
    onSuccess: (_, { status }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.details });
      queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.audit });
      toast(TITULO_SUCESSO[status]);
    },
    onError: (error: Error) => {
      toast.error('Erro ao alterar status', { description: createAppError(error).message });
    },
  });

  return { setStatus };
};
