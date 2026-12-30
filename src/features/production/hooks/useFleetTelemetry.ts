import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AUTO_REFRESH_INTERVAL_MS, intervaloAuto } from '@/lib/queryConfig';

export interface FleetTelemetry {
  machineId: string;
  machineName: string;
  /** OEE calculado pelo banco (0-100). null quando a maquina nao teve ciclo. */
  oee: number | null;
  produced: number;
  jobs: number;
  losses: number;
  /** Horas entre falhas — quanto maior, mais saudavel. */
  mtbf: number | null;
  calculatedAt: string;
}

interface LinhaMetrica {
  machine_id: string;
  oee_score: number | null;
  total_produced: number | null;
  total_jobs: number | null;
  total_losses: number | null;
  avg_time_between_failures: number | null;
  calculated_at: string;
  machines: { name: string | null } | null;
}

/**
 * Telemetria real da frota: ultima metrica de cada maquina em
 * `machine_health_metrics`, populada pela rotina refresh_machine_health_metrics.
 *
 * O painel lateral antes desenhava Math.random() a cada 3s — um grafico bonito
 * que nao media nada. Aqui a serie vem do banco; quando nao ha metrica, o painel
 * diz isso em vez de inventar numero.
 */
export function useFleetTelemetry(limit = 12) {
  return useQuery({
    queryKey: ['fleet-telemetry', limit],
    queryFn: async (): Promise<FleetTelemetry[]> => {
      const { data, error } = await supabase
        .from('machine_health_metrics')
        .select(
          'machine_id, oee_score, total_produced, total_jobs, total_losses, avg_time_between_failures, calculated_at, machines(name)',
        )
        .order('calculated_at', { ascending: false })
        .limit(limit * 3);
      if (error) throw error;

      const porMaquina = new Map<string, LinhaMetrica>();
      for (const row of (data ?? []) as unknown as LinhaMetrica[]) {
        if (!porMaquina.has(row.machine_id)) porMaquina.set(row.machine_id, row);
      }

      return Array.from(porMaquina.values())
        .slice(0, limit)
        .map((row) => ({
          machineId: row.machine_id,
          machineName: row.machines?.name ?? 'Máquina sem nome',
          oee: row.oee_score,
          produced: row.total_produced ?? 0,
          jobs: row.total_jobs ?? 0,
          losses: row.total_losses ?? 0,
          mtbf: row.avg_time_between_failures,
          calculatedAt: row.calculated_at,
        }));
    },
    staleTime: 60_000,
    refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
  });
}
