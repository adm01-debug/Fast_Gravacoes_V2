import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { usePackagingSettings, computeSla } from './usePackagingSettings';
import { usePackagingSlaOverrides } from './usePackagingSlaOverrides';

type LiteTask = {
  status: string;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  jobs?: { technique_id: string | null; client: string | null } | null;
};

type UntypedSupabase = {
  from: (t: string) => {
    select: (cols: string) => {
      in: (col: string, vals: string[]) => Promise<{ data: unknown; error: unknown }>;
    };
  };
};

/**
 * Retorna a contagem de tarefas de manuseio com SLA vencido.
 * Usado para exibir badge na sidebar.
 *
 * A.8.55: antes a falha virava `0` — a sidebar dizia "nenhuma vencida" tambem
 * quando a leitura nao aconteceu. O erro agora sobe (`isError`) e a sidebar
 * avisa em vez de mentir. O calculo continua no cliente de proposito: o nivel
 * de SLA depende da tecnica + regras de override (computeSla), que nao existem
 * em SQL — refazer a regra em RPC criaria uma segunda verdade sobre o SLA.
 */
export function usePackagingOverdueCount() {
  const { data: settings } = usePackagingSettings();
  const { data: overrides } = usePackagingSlaOverrides();

  return useQuery<number>({
    queryKey: ['packaging-overdue-count', overrides?.length ?? 0],
    enabled: !!settings,
    staleTime: 60_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      if (!settings) return 0;
      const db = supabase as unknown as UntypedSupabase;
      const { data, error } = await db
        .from('packaging_tasks')
        .select('status, created_at, started_at, completed_at, jobs:job_id(technique_id, client)')
        .in('status', ['pending', 'in_triage', 'packaging']);
      if (error) throw error;
      const tasks = (data as LiteTask[] | null) ?? [];
      return tasks.filter((t) => computeSla(t, settings, overrides).level === 'overdue').length;
    },
  });
}
