import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * `job_status_audit` é a trilha antiga de status da OS. Ninguém grava mais nela
 * (a policy nega escrita do cliente), mas guarda o que `job_status_history` não
 * tem: a produção e as perdas antes/depois de cada alteração. O SELECT é só de
 * coordenador e gerente; para os demais a consulta volta vazia (RLS) e a tela
 * esconde o bloco.
 */
export interface JobStatusAuditLegacyEntry {
  id: string;
  job_id: string;
  old_status: string | null;
  new_status: string | null;
  old_produced_quantity: number | null;
  new_produced_quantity: number | null;
  old_lost_pieces: number | null;
  new_lost_pieces: number | null;
  changed_by: string | null;
  changed_at: string | null;
  changed_by_name: string | null;
}

export function useJobStatusAuditLegacy(jobId: string) {
  return useQuery({
    queryKey: ['job-status-audit-legacy', jobId],
    enabled: !!jobId,
    queryFn: async (): Promise<JobStatusAuditLegacyEntry[]> => {
      const { data, error } = await supabase
        .from('job_status_audit')
        .select('*')
        .eq('job_id', jobId)
        .order('changed_at', { ascending: false });
      if (error) throw error;

      const linhas = data ?? [];
      const ids = [...new Set(linhas.map((l) => l.changed_by).filter((v): v is string => !!v))];
      const nomes = new Map<string, string | null>();
      if (ids.length > 0) {
        const { data: perfis } = await supabase.from('profiles').select('id, full_name').in('id', ids);
        (perfis ?? []).forEach((p) => nomes.set(p.id, p.full_name));
      }

      return linhas.map((l) => ({
        ...l,
        changed_by_name: l.changed_by ? (nomes.get(l.changed_by) ?? null) : null,
      }));
    },
  });
}
