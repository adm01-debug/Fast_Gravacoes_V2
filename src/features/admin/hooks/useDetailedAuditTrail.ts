import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// Etapa 205/108: a trilha de auditoria de OS passou a ser a oficial
// (public.audit_log, gravada por audit_jobs/audit_trigger_func). A tabela
// job_status_audit continua existindo com o historico antigo, mas nao recebe
// mais escrita. O formato abaixo e o mesmo consumido pela tela, derivado de
// old_data/new_data de cada registro de entity_type = 'jobs'.
export interface JobStatusAudit {
  id: string;
  job_id: string;
  old_status: string | null;
  new_status: string | null;
  old_produced_quantity: number | null;
  new_produced_quantity: number | null;
  old_lost_pieces: number | null;
  new_lost_pieces: number | null;
  changed_by: string | null;
  changed_at: string;
  profiles?: {
    full_name: string | null;
  };
  jobs?: {
    order_number: string | null;
  };
}

interface AuditLogRow {
  id: string;
  entity_id: string;
  actor_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}

export interface MachineEventAudit {
  id: string;
  machine_id: string;
  event_type: string;
  old_value: string;
  new_value: string;
  performed_by: string;
  performed_at: string;
  profiles?: {
    full_name: string | null;
  };
  machines?: {
    name: string;
  };
}

// Narrow-cast to allow querying tables not yet in the generated Database types.
const untypedClient = supabase as unknown as {
  from: (t: string) => ReturnType<typeof supabase.from>;
};

export function useDetailedAuditTrail() {
  const jobAuditQuery = useQuery({
    queryKey: ['job-status-audit'],
    queryFn: async () => {
      const { data, error } = await untypedClient
        .from('audit_log')
        .select('id, entity_id, actor_id, old_data, new_data, created_at')
        .eq('entity_type', 'jobs')
        .eq('action', 'UPDATE')
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;

      const rows = (data ?? []) as unknown as AuditLogRow[];
      const actorIds = [...new Set(rows.map(r => r.actor_id).filter((v): v is string => !!v))];
      const jobIds = [...new Set(rows.map(r => r.entity_id))];

      const [{ data: profiles }, { data: jobs }] = await Promise.all([
        actorIds.length
          ? supabase.from('profiles').select('id, full_name').in('id', actorIds)
          : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
        jobIds.length
          ? supabase.from('jobs').select('id, order_number').in('id', jobIds)
          : Promise.resolve({ data: [] as { id: string; order_number: string | null }[] }),
      ]);

      const profileById = new Map((profiles ?? []).map(p => [p.id, p.full_name]));
      const jobById = new Map((jobs ?? []).map(j => [j.id, j.order_number]));

      const pick = (row: Record<string, unknown> | null, key: string) => row?.[key] ?? null;

      return rows.map((row): JobStatusAudit => ({
        id: row.id,
        job_id: row.entity_id,
        old_status: pick(row.old_data, 'status') as string | null,
        new_status: pick(row.new_data, 'status') as string | null,
        old_produced_quantity: pick(row.old_data, 'produced_quantity') as number | null,
        new_produced_quantity: pick(row.new_data, 'produced_quantity') as number | null,
        old_lost_pieces: pick(row.old_data, 'lost_pieces') as number | null,
        new_lost_pieces: pick(row.new_data, 'lost_pieces') as number | null,
        changed_by: row.actor_id,
        changed_at: row.created_at,
        profiles: row.actor_id ? { full_name: profileById.get(row.actor_id) ?? null } : undefined,
        jobs: { order_number: jobById.get(row.entity_id) ?? null },
      }));
    },
    staleTime: 30000,
  });

  const machineAuditQuery = useQuery({
    queryKey: ['machine-event-audit'],
    queryFn: async () => {
      const { data, error } = await untypedClient
        .from('machine_event_audit')
        .select(`
          *,
          profiles:performed_by(full_name),
          machines:machine_id(name)
        `)
        .order('performed_at', { ascending: false })
        .limit(10);

      if (error) throw error;
      return ((data ?? []) as unknown as MachineEventAudit[]);
    },
    staleTime: 30000,
  });

  return {
    jobAudits: jobAuditQuery.data || [],
    machineAudits: machineAuditQuery.data || [],
    isLoading: jobAuditQuery.isLoading || machineAuditQuery.isLoading,
  };
}
