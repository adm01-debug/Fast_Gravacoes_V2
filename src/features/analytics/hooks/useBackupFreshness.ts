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
  /**
   * Etapa 116: tabelas que bateram o teto de páginas na última execução — o
   * backup saiu incompleto para elas. Lista vazia = cópia completa; `null` =
   * não foi possível ler `backup_logs` (acesso restrito), então o frescor não
   * pode ser apresentado como garantia de cópia completa.
   */
  tabelas_incompletas: string[] | null;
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
      const frescor = data as Omit<BackupFreshness, 'tabelas_incompletas'>;

      const { data: ultimaExecucao, error: erroExecucao } = await supabase
        .from('backup_logs')
        .select('truncated_tables')
        .order('created_at', { ascending: false })
        .limit(1);
      if (erroExecucao) {
        logger.error(
          'Falha ao ler as tabelas incompletas do último backup',
          erroExecucao,
          'useBackupFreshness',
        );
      }

      return {
        ...frescor,
        tabelas_incompletas: erroExecucao
          ? null
          : (ultimaExecucao?.[0]?.truncated_tables ?? []),
      };
    },
  });
}
