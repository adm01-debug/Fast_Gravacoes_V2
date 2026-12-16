import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';

/**
 * Números reais do módulo de manutenção para o painel de telemetria técnica.
 * Antes deste hook o painel exibia "API Latency 12ms", "GPU Clusters 4 active" e
 * um alerta de vibração no eixo Z fixos no código — nada disso vinha de leitura
 * alguma, e o assistente técnico lia como diagnóstico.
 */
export interface SaudeManutencao {
  alertasAbertos: number;
  alertasCriticos: number;
  preventivasAtrasadas: number;
  ultimaManutencaoEm: string | null;
  carregando: boolean;
  falhou: boolean;
}

async function lerSaudeManutencao() {
  const agora = new Date().toISOString();

  const [alertas, criticos, atrasadas, ultimoRegistro] = await Promise.all([
    supabase.from('maintenance_alerts').select('id', { count: 'exact', head: true }).eq('is_resolved', false),
    supabase
      .from('maintenance_alerts')
      .select('id', { count: 'exact', head: true })
      .eq('is_resolved', false)
      .eq('alert_type', 'critical'),
    supabase
      .from('maintenance_schedules')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .lt('next_due_at', agora),
    supabase
      .from('maintenance_records')
      .select('completed_at')
      .not('completed_at', 'is', null)
      .order('completed_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  for (const resultado of [alertas, criticos, atrasadas, ultimoRegistro]) {
    if (resultado.error) throw resultado.error;
  }

  return {
    alertasAbertos: alertas.count ?? 0,
    alertasCriticos: criticos.count ?? 0,
    preventivasAtrasadas: atrasadas.count ?? 0,
    ultimaManutencaoEm: (ultimoRegistro.data as { completed_at: string | null } | null)?.completed_at ?? null,
  };
}

export function useSaudeManutencao(): SaudeManutencao {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['saude-manutencao-painel-tecnico'],
    queryFn: lerSaudeManutencao,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

  return {
    alertasAbertos: data?.alertasAbertos ?? 0,
    alertasCriticos: data?.alertasCriticos ?? 0,
    preventivasAtrasadas: data?.preventivasAtrasadas ?? 0,
    ultimaManutencaoEm: data?.ultimaManutencaoEm ?? null,
    carregando: isLoading,
    falhou: isError,
  };
}