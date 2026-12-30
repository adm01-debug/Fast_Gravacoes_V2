import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { intervaloAuto } from '@/lib/queryConfig';

// #189/#214/#215: as abas Geral e Backup mostravam "Conectado", "Ativa e
// segura" e "Configurar" como texto fixo, igual para todo mundo e sempre.
// Este hook entrega o estado observado de verdade.

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface HealthCheck {
  status: CheckStatus;
  /** Latência (ms) ou contagem, conforme `observedUnit`. */
  observedValue?: number;
  observedUnit?: string;
  time?: string;
  output?: string;
}

export interface HealthReport {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  checks: Record<string, HealthCheck>;
}

/** Estado real do banco e da autenticação, via edge `health-check`. */
export function useSystemHealth() {
  return useQuery({
    queryKey: ['system-health'],
    queryFn: async (): Promise<HealthReport> => {
      const { data, error } = await supabase.functions.invoke('health-check');
      if (error) throw error;
      if (!data || typeof data !== 'object' || !data.status) {
        throw new Error('Resposta inesperada do health-check');
      }
      return data as HealthReport;
    },
    staleTime: 60_000,
    refetchInterval: () => intervaloAuto(120_000),
    retry: 1,
  });
}

export interface IntegrationStatus {
  /** `unknown` = existe configuração? não conseguimos verificar nesta sessão. */
  state: 'connected' | 'disconnected' | 'unknown';
  detail: string;
}

/** Último backup gravado em `backup_logs`. */
export function useLastBackup() {
  return useQuery({
    queryKey: ['last-backup'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('backup_logs')
        .select('backup_id, created_at, tables_backed_up')
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) throw error;
      return data?.[0] ?? null;
    },
    staleTime: 5 * 60_000,
    retry: 0,
  });
}
