import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";
import { intervaloAuto } from '@/lib/queryConfig';

/**
 * Saúde dos agendamentos automáticos (pg_cron).
 * Lê `public.get_cron_health()` — função SECURITY DEFINER que só responde
 * para coordenadores/gestores e devolve o status da última execução mais
 * a contagem de falhas consecutivas por rotina.
 */
export const cronHealthRowSchema = z.object({
  jobid: z.number(),
  jobname: z.string().nullable(),
  schedule: z.string().nullable(),
  active: z.boolean().nullable(),
  last_status: z.string().nullable(),
  last_run: z.string().nullable(),
  last_duration_ms: z.number().nullable(),
  consecutive_failures: z.number().nullable(),
  last_error: z.string().nullable(),
});

export type CronHealthRow = z.infer<typeof cronHealthRowSchema>;

/** Nº de ciclos falhados seguidos a partir do qual a rotina é considerada crítica. */
export const CRON_FAILURE_ALERT_THRESHOLD = 3;

export function useCronHealth(enabled = true) {
  return useQuery<CronHealthRow[]>({
    queryKey: ["cron-health"],
    enabled,
    // Etapa 178 (PERF-02): `get_cron_health` custa ~3,6 s de banco por execucao
    // (~520 execucoes / 3.565 s em stats.md). Com 60 s cada aba aberta consumia
    // ~8,5 s de banco por minuto — insustentavel num painel de parede. 5 min e
    // o mesmo intervalo que `useCronHealthHistory` ja usa. Enquanto a funcao
    // nao ficar barata (etapa 104), o intervalo longo e a unica protecao.
    refetchInterval: () => intervaloAuto(300_000),
    queryFn: async () => {
      // `get_cron_health` é uma função customizada; o client tipado ainda não a
      // conhece, por isso a chamada é feita de forma não tipada + validada com Zod.
      const { data, error } = await (
        supabase.rpc as unknown as (
          fn: string,
        ) => Promise<{ data: unknown; error: { message: string } | null }>
      )("get_cron_health");

      if (error) throw new Error(error.message);
      const parsed = z.array(cronHealthRowSchema).safeParse(data ?? []);
      return parsed.success ? parsed.data : [];
    },
    retry: false,
  });
}

export function isCronCritical(row: CronHealthRow): boolean {
  return (row.consecutive_failures ?? 0) >= CRON_FAILURE_ALERT_THRESHOLD;
}
