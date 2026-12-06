import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

// A.4.15: o backup por tabela roda todo dia às 06:30 UTC. Sem esta leitura a
// rotina podia estar parada há semanas sem ninguém notar — o painel mostra a
// idade do último backup e o estado vindo de `check_backup_freshness()`.
export type BackupFreshnessStatus = 'em_dia' | 'atrasado' | 'sem_execucao';

export interface BackupFreshness {
  ok: boolean;
  status: BackupFreshnessStatus;
  ultimo_backup: string | null;
  idade_dias: number | null;
}

export function useBackupFreshness() {
  return useQuery({
    queryKey: ['backup-freshness'],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<BackupFreshness> => {
      const { data, error } = await supabase.rpc('check_backup_freshness');
      if (error) {
        logger.error('Falha ao consultar a idade do backup', error, 'useBackupFreshness');
        throw error;
      }
      return data as BackupFreshness;
    },
  });
}
