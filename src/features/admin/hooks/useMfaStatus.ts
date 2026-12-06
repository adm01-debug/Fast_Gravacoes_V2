import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth';
import { logger } from '@/lib/logger';

export interface MfaStatus {
  /** `totp_enabled` do espelho. */
  enabled: boolean;
  /** Quando o fator foi verificado, para o gestor saber desde quando. */
  verifiedAt: string | null;
}

const SEM_REGISTROS: ReadonlyMap<string, MfaStatus> = new Map();

/**
 * Status de 2FA de outros usuarios (espelho em public.user_mfa_settings).
 *
 * A leitura de linhas alheias depende da policy
 * `Coordinators can view all MFA settings` (SELECT para coordinator/manager);
 * para os outros papeis o hook nao consulta e `canRead` fica false, para a tela
 * esconder a informacao em vez de mostrar um quadro falso.
 *
 * A fonte de verdade do 2FA e `auth.mfa`: esta tabela e um espelho mantido pelo
 * TwoFactorSetup, entao usuario sem linha significa "nao ativado/desconhecido",
 * nunca erro.
 */
export function useMfaStatus(userIds: string[]) {
  const { role } = useAuth();
  // `app_private.has_role` da policy e estrito (papel exato e ativo): admin NAO
  // herda coordinator, logo `isCoordinator` do useAuth (que inclui admin) daria
  // leitura vazia e a tela mostraria todo mundo como "nao ativado". Papel
  // diferente destes dois: a coluna some, em vez de mentir.
  const canRead = role === 'coordinator' || role === 'manager';

  const ids = useMemo(() => Array.from(new Set(userIds)).sort(), [userIds]);

  const query = useQuery({
    queryKey: ['mfa-status', ids],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_mfa_settings')
        .select('user_id, totp_enabled, totp_verified_at')
        .in('user_id', ids);

      if (error) {
        logger.error('Falha ao ler status de 2FA dos operadores', error, 'useMfaStatus');
        throw error;
      }

      const porUsuario = new Map<string, MfaStatus>();
      for (const linha of data ?? []) {
        porUsuario.set(linha.user_id, {
          enabled: linha.totp_enabled,
          verifiedAt: linha.totp_verified_at,
        });
      }
      return porUsuario as ReadonlyMap<string, MfaStatus>;
    },
    enabled: canRead && ids.length > 0,
    staleTime: 1000 * 60 * 5,
  });

  return {
    canRead,
    statusByUser: query.data ?? SEM_REGISTROS,
    isLoading: query.isLoading && query.fetchStatus !== 'idle',
    error: query.error,
  };
}
