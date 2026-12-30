import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { defaultQueryOptions } from '@/lib/queryConfig';

export interface TPMExecutionAuditLog {
  id: string;
  field_name: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string | null;
  changed_by: string | null;
  changed_by_name: string | null;
}

type LinhaDeTrilha = Omit<TPMExecutionAuditLog, 'changed_by_name'>;

/**
 * Trilha de auditoria da execucao TPM: quem mudou o status ou a observacao e
 * qual era o valor anterior. O trigger trigger_audit_tpm_execution grava cada
 * mudanca em tpm_execution_audit_logs e nenhuma tela lia essas linhas.
 *
 * changed_by referencia auth.users(id), nao profiles: nao existe FK declarada
 * para profiles, entao o embed do PostgREST devolveria PGRST200 e derrubaria a
 * query inteira. Os nomes vem de uma consulta separada e sao unidos em memoria;
 * quando a RLS de profiles nao devolver a linha, changed_by_name fica null e a
 * tela mostra o rotulo generico.
 */
export function useTPMExecutionAuditLogs(executionId?: string) {
  return useQuery({
    queryKey: ['tpm-execution-audit-logs', executionId],
    enabled: Boolean(executionId),
    queryFn: async (): Promise<TPMExecutionAuditLog[]> => {
      const { data, error } = await supabase
        .from('tpm_execution_audit_logs')
        .select('id, field_name, old_value, new_value, created_at, changed_by')
        .eq('execution_id', executionId as string)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const linhas = (data ?? []) as LinhaDeTrilha[];
      const autores = Array.from(
        new Set(linhas.map((l) => l.changed_by).filter((id): id is string => Boolean(id))),
      );

      const nomes = new Map<string, string>();
      if (autores.length > 0) {
        const { data: perfis, error: erroPerfis } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', autores);
        // Falha ou RLS sem retorno nao derruba a trilha: fica sem o nome.
        if (!erroPerfis) {
          for (const p of (perfis ?? []) as Array<{ id: string; full_name: string | null }>) {
            if (p.full_name) nomes.set(p.id, p.full_name);
          }
        }
      }

      return linhas.map((l) => ({
        ...l,
        changed_by_name: l.changed_by ? nomes.get(l.changed_by) ?? null : null,
      }));
    },
    // Zero, nao STALE_TIMES.DYNAMIC: o supervisor aprova ou pede correcao de
    // dentro do proprio modal, que troca a view pelo spinner e a remonta ao
    // recarregar os detalhes (ExecutionDetailsModal.loadDetails). Com a trilha
    // "fresca" por 45s o remount reaproveitava o cache e a linha que o trigger
    // acabou de gravar — quem aprovou, quem reprovou — ficava de fora na hora
    // em que o supervisor olha. Nenhuma outra tela le esta chave.
    staleTime: 0,
    ...defaultQueryOptions,
  });
}
