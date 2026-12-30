import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';

export interface OperatorAudit {
  id: string;
  operator_id: string;
  operator_name: string | null;
  action: string;
  performed_by: string;
  performed_by_name: string | null;
  reason: string | null;
  created_at: string;
}

export function useOperatorAudit(operatorId?: string) {
  const { data: auditLogs, isLoading } = useQuery({
    queryKey: ['operator-status-audit', operatorId],
    queryFn: async () => {
      let query = supabase.from('operator_status_audit').select('*');

      if (operatorId) {
        query = query.eq('operator_id', operatorId);
      }

      // A.5.4: sem paginacao o PostgREST corta em max-rows (1000) e o resto da
      // auditoria do operador some sem erro.
      const rows = await fetchAllRows<OperatorAudit>((o, l) =>
        query.order('created_at', { ascending: false }).range(o, o + l - 1),
      );
      return rows;
    },
  });

  return {
    data: auditLogs, // Mantendo compatibilidade com OperatorAuditHistory.tsx que usa { data: auditEntries }
    auditLogs,
    isLoading,
  };
}
