import { useQuery } from '@tanstack/react-query';
import { autoRefreshInterval } from '@/lib/queryConfig';
import { supabase } from '@/integrations/supabase/client';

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
    refetchInterval: autoRefreshInterval(120_000),
    retry: 1,
  });
}

export interface IntegrationStatus {
  /** `unknown` = existe configuração? não conseguimos verificar nesta sessão. */
  state: 'connected' | 'disconnected' | 'unknown';
  detail: string;
}

/**
 * Bitrix24: o token OAuth fica em `bitrix24_oauth_tokens` (somente service
 * role). Um cliente comum não lê a tabela, então a contagem vem zero — o que
 * NÃO prova ausência de configuração. Só reportamos "conectado" quando há
 * linha legível e token ainda válido; caso contrário "não verificável".
 */
export function useBitrixStatus() {
  return useQuery({
    queryKey: ['bitrix-status'],
    queryFn: async (): Promise<IntegrationStatus> => {
      const { data, error } = await supabase
        .from('bitrix24_oauth_tokens')
        .select('expires_at')
        .order('expires_at', { ascending: false })
        .limit(1);
      if (error) {
        return { state: 'unknown', detail: 'Não verificável neste perfil (token protegido)' };
      }
      const row = data?.[0];
      if (!row) {
        return { state: 'disconnected', detail: 'Nenhum token OAuth registrado' };
      }
      const valid = new Date(row.expires_at).getTime() > Date.now();
      return valid
        ? { state: 'connected', detail: `Token válido até ${new Date(row.expires_at).toLocaleDateString('pt-BR')}` }
        : { state: 'disconnected', detail: 'Token expirado — reconecte no hub de integrações' };
    },
    staleTime: 5 * 60_000,
    retry: 0,
  });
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
