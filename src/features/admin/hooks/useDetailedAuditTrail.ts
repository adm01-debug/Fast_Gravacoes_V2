import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';


/**
 * Etapa 108: a trilha viva de status da OS e public.job_status_history.
 * job_status_audit foi descontinuada (somente leitura) por duplicar exatamente
 * este historico; a tela deixou de ler a tabela morta.
 */
export interface JobStatusAudit {
  id: string;
  job_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  created_at: string | null;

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
      // changed_by aponta para auth.users, nao para profiles: sem embed de
      // profiles (o PostgREST recusaria o join inexistente).
      const { data, error } = await untypedClient

        .from('job_status_history')
        .select(`
          *,
          jobs:job_id(order_number)
        `)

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
        previous_status: pick(row.old_data, 'status') as string | null,
        new_status: row.new_data?.status as string ?? '',
        changed_by: row.actor_id,
        created_at: row.created_at ?? null,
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
