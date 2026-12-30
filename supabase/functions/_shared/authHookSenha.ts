// Decisão do Auth Hook `password_verification_attempt` (etapa 231).
//
// O Supabase envia só `{ user_id, valid }` e espera `{ decision }`:
// https://supabase.com/docs/guides/auth/auth-hooks/password-verification-hook
//
// O hook só IMPÕE o bloqueio de conta já gravado em `login_lockouts`. Ele não
// conta a falha: hoje quem conta é `check-login-lockout`
// (`record_server_failure`), e contar nos dois lugares travaria a conta na
// metade das tentativas. IP e país não chegam no payload.

export interface DepsHookSenha {
  emailDoUsuario(userId: string): Promise<string | null>;
  travadaAte(email: string): Promise<string | null>;
}

export type DecisaoHookSenha =
  | { decision: 'continue' }
  | { decision: 'reject'; message: string; should_logout_user: false };

export async function decidirTentativaDeSenha(
  payload: unknown,
  deps: DepsHookSenha,
  agora: Date = new Date(),
): Promise<DecisaoHookSenha> {
  const userId = (payload as { user_id?: unknown } | null)?.user_id;
  if (typeof userId !== 'string' || !userId) return { decision: 'continue' };

  const email = (await deps.emailDoUsuario(userId))?.toLowerCase().trim();
  if (!email) return { decision: 'continue' };

  const ate = await deps.travadaAte(email);
  if (!ate || new Date(ate) <= agora) return { decision: 'continue' };

  // `should_logout_user: false`: quem erra a senha de outra pessoa não pode
  // derrubar as sessões abertas do dono da conta.
  return {
    decision: 'reject',
    message: 'Conta temporariamente bloqueada por excesso de tentativas.',
    should_logout_user: false,
  };
}
