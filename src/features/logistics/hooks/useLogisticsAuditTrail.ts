import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// A.5.39 — a aba "Auditoria" da logistica era um placeholder que prometia
// "Hyper-Audit Hash Chain" e "21 CFR Part 11" sem ler nada. A trilha real ja
// existe em `audit_log` (hash + previous_hash encadeados); aqui ela e
// consultada para os envios.
export interface LogisticsAuditEntry {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_email: string | null;
  changed_fields: string[] | null;
  hash: string | null;
  previous_hash: string | null;
  created_at: string;
}

export const LOGISTICS_AUDIT_LIMIT = 200;

export function useLogisticsAuditTrail() {
  return useQuery({
    queryKey: ['logistics-audit-trail'],
    queryFn: async (): Promise<LogisticsAuditEntry[]> => {
      const { data, error } = await supabase
        .from('audit_log')
        .select('id, entity_type, entity_id, action, actor_email, changed_fields, hash, previous_hash, created_at')
        .in('entity_type', ['shipments', 'shipping_providers'])
        .order('created_at', { ascending: false })
        .limit(LOGISTICS_AUDIT_LIMIT);

      if (error) {
        // Sem permissao (operador) devolve lista vazia sem quebrar a UI.
        if (error.code === '42501' || error.message?.includes('permission')) return [];
        throw error;
      }
      return (data ?? []) as LogisticsAuditEntry[];
    },
    staleTime: 30_000,
  });
}
