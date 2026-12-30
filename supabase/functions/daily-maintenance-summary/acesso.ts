import { authenticate, type AppRole, requireRole, type UserClient } from '../_shared/auth.ts';
import { requireCronSecret } from '../_shared/cronAuth.ts';
import { getOrCreateRequestId, withRequestId } from '../_shared/logger.ts';

/**
 * AT.26: quem abre o Dashboard e a Central de Notificações (telas que chamam a
 * função) são os quatro papéis, o mesmo recorte de `has_any_active_role()` que
 * a RLS usa para ler `daily_summaries`. Sessão sem papel ativo não passa: a
 * função lê e grava com service_role.
 */
export const PAPEIS_DO_RESUMO: readonly AppRole[] = ['admin', 'manager', 'coordinator', 'operator'];

export async function autorizarResumo(
  req: Request,
  options: { supabaseUrl: string; supabaseAnonKey: string; corsHeaders: Record<string, string> },
  deps: { createUserClient?: (url: string, anonKey: string, authHeader: string) => UserClient } = {},
): Promise<Response | null> {
  const { supabaseUrl, supabaseAnonKey, corsHeaders } = options;

  // O agendador não tem usuário: prova o segredo do cron e segue.
  if (requireCronSecret(req, { failClosed: true, corsHeaders }) === null) return null;

  const requestId = getOrCreateRequestId(req);
  const cors = withRequestId(corsHeaders, requestId);
  const auth = await authenticate(
    req,
    { supabaseUrl, supabaseAnonKey, requestId, corsHeaders: cors },
    deps,
  );
  if (!auth.ok) return auth.response;
  return requireRole(auth.ctx, PAPEIS_DO_RESUMO, { requestId, corsHeaders: cors });
}
