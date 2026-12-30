import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import type { AuditFilters } from '@/lib/schemas/auditLog';

const CONTEXT = 'useAuditSideModules';

export interface AuditSideModule {
  entityType: 'machine_event_audit' | 'technical_sheet_audit';
  count: number;
}

/**
 * Conta os eventos de maquina (public.machine_event_audit) e de ficha tecnica
 * (public.technical_sheet_audit), que tem trilha propria e nunca chegam ao
 * public.audit_log. O SELECT das duas tabelas esta liberado para coordenador e
 * gerente, os mesmos papeis que alcancam /audit (policies.md: "Staff can view
 * machine event audit" e "Technical sheet audit visible to active roles").
 */
export function useAuditSideModules(filters: AuditFilters) {
  // entityType/entityId/action/actorId sao colunas exclusivas do audit_log: com
  // um desses filtros ativo, somar estas tabelas exibiria evento que o filtro
  // mandou excluir.
  const semFiltroDeAuditLog =
    !filters.entityType && !filters.entityId && !filters.action && !filters.actorId;
  const limit = filters.limit ?? 100;

  return useQuery<AuditSideModule[]>({
    queryKey: ['audit-side-modules', filters.fromDate, filters.toDate, limit],
    enabled: semFiltroDeAuditLog,
    staleTime: 30_000,
    queryFn: async () => {
      const desde = filters.fromDate ? new Date(filters.fromDate).toISOString() : null;
      let ate: string | null = null;
      if (filters.toDate) {
        const fim = new Date(filters.toDate);
        // Inclui o dia inteiro, como useAuditTrail faz no audit_log.
        fim.setHours(23, 59, 59, 999);
        ate = fim.toISOString();
      }

      let maquinas = supabase
        .from('machine_event_audit')
        .select('id')
        .order('performed_at', { ascending: false })
        .limit(limit);
      if (desde) maquinas = maquinas.gte('performed_at', desde);
      if (ate) maquinas = maquinas.lte('performed_at', ate);

      let fichas = supabase
        .from('technical_sheet_audit')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (desde) fichas = fichas.gte('created_at', desde);
      if (ate) fichas = fichas.lte('created_at', ate);

      const [eventosMaquina, eventosFicha] = await Promise.all([maquinas, fichas]);

      if (eventosMaquina.error) {
        logger.error('Failed to count machine audit events', eventosMaquina.error, CONTEXT);
        throw eventosMaquina.error;
      }
      if (eventosFicha.error) {
        logger.error('Failed to count technical sheet audit events', eventosFicha.error, CONTEXT);
        throw eventosFicha.error;
      }

      return [
        { entityType: 'machine_event_audit', count: eventosMaquina.data?.length ?? 0 },
        { entityType: 'technical_sheet_audit', count: eventosFicha.data?.length ?? 0 },
      ];
    },
  });
}
