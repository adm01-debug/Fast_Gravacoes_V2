import { useQuery } from '@tanstack/react-query';
import { autoRefreshInterval } from '@/lib/queryConfig';
import { supabase } from '@/integrations/supabase/client';
import type { PackagingSettings, SlaLevel, SlaTaskInput } from './usePackagingSettings';

export interface ServerSla {
  level: SlaLevel;
  elapsedHours: number;
  slaHours: number;
  progressPct: number;
}

export interface ServerSlaItem {
  id: string;
  task: SlaTaskInput;
  /** Já com o SLA efetivo (global ou override de cliente/técnica) aplicado. */
  settings: PackagingSettings;
}

const NIVEIS: SlaLevel[] = ['ok', 'warning', 'overdue'];

/**
 * Confere no banco o nível de SLA das tarefas de embalagem com a RPC
 * `packaging_task_sla_status`. O banco usa o relógio do servidor; o cálculo no
 * navegador (`computeSla`) usa o relógio do computador de quem olha, que pode
 * estar adiantado ou atrasado. Falha na RPC não derruba a tela: a tarefa fica
 * sem entrada no mapa e o chamador cai no cálculo local. Só confirma as
 * tarefas que o navegador já sinalizou (atrasada/próxima do limite) e só vale
 * para o banner de alertas; cards e contadores seguem o cálculo local.
 */
export function usePackagingSlaServer(items: ServerSlaItem[]) {
  const chave = items.map((i) => `${i.id}:${i.task.status}:${i.task.started_at ?? ''}`).join('|');

  return useQuery({
    queryKey: ['packaging-sla-server', chave],
    enabled: items.length > 0,
    staleTime: 60_000,
    // O tempo corre: reconfere a cada minuto com a tela aberta.
    refetchInterval: autoRefreshInterval(60_000),
    queryFn: async (): Promise<Map<string, ServerSla>> => {
      const mapa = new Map<string, ServerSla>();
      await Promise.all(
        items.map(async ({ id, task, settings }) => {
          const { data, error } = await supabase.rpc('packaging_task_sla_status', {
            _created_at: task.created_at,
            _started_at: task.started_at as string,
            _status: task.status,
            _sla_triage: settings.sla_triage_hours,
            _sla_packaging: settings.sla_packaging_hours,
            _sla_total: settings.sla_total_hours,
            _warn_pct: settings.warning_threshold_pct,
          });
          const linha = data?.[0];
          if (error || !linha || !NIVEIS.includes(linha.level as SlaLevel)) return;
          mapa.set(id, {
            level: linha.level as SlaLevel,
            elapsedHours: Number(linha.elapsed_hours),
            slaHours: Number(linha.sla_hours),
            progressPct: Number(linha.progress_pct),
          });
        }),
      );
      return mapa;
    },
  });
}
