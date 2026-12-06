import { supabase } from '@/integrations/supabase/client';

/**
 * Grava o espelho de 2FA em public.user_mfa_settings (o gestor le essa tabela;
 * a fonte de verdade continua sendo `auth.mfa`).
 *
 * Dois detalhes que faziam a gravacao falhar calada:
 * - sem `onConflict: 'user_id'` o PostgREST resolve o conflito pela PK (`id`),
 *   que nunca e enviada, e a segunda gravacao do mesmo usuario bate na unique
 *   `user_mfa_settings_user_id_key` (23505);
 * - UPDATE barrado por RLS volta 204 com 0 linhas e nenhum erro, por isso o
 *   `.select('id')` e a contagem de linhas afetadas.
 */
export async function gravarEspelhoMfa(
  userId: string,
  habilitado: boolean,
): Promise<{ ok: boolean; error: unknown }> {
  const { data, error } = await supabase
    .from('user_mfa_settings')
    .upsert(
      {
        user_id: userId,
        totp_enabled: habilitado,
        totp_verified_at: habilitado ? new Date().toISOString() : null,
      },
      { onConflict: 'user_id' },
    )
    .select('id');

  if (error) return { ok: false, error };
  if (!data || data.length === 0) {
    return { ok: false, error: new Error('nenhuma linha gravada em user_mfa_settings') };
  }
  return { ok: true, error: null };
}
