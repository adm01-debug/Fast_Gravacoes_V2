import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface TPMFrozenExecution {
  id: string;
  status: string | null;
  notes: string | null;
  finished_at: string | null;
  created_at: string | null;
}

/**
 * Cópia congelada da execução no momento da aprovação (`tpm_executions`, escrita
 * pelo gatilho `trg_freeze_tpm_execution_on_approval`). Devolve `null` quando a
 * execução ainda não foi aprovada.
 */
export function useTPMFrozenExecution(recordId: string | null | undefined) {
  return useQuery({
    queryKey: ['tpm-frozen-execution', recordId],
    enabled: !!recordId,
    queryFn: async (): Promise<TPMFrozenExecution | null> => {
      const { data, error } = await supabase
        .from('tpm_executions')
        .select('id, status, notes, finished_at, created_at')
        .eq('id', recordId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}
