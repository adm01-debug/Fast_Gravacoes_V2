import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { authLimiter } from '@/lib/rateLimiter';

export interface LockoutStatus {
  locked: boolean;
  remaining_minutes?: number;
  lockout_minutes?: number;
  message?: string;
  attempts_remaining?: number;
  blocked_by_ip?: boolean;
  geo_blocked?: boolean;
  country_code?: string | null;
  country_name?: string | null;
  block_reason?: string | null;
  /** true quando o gate respondeu 429 (cota esgotada) — não é decisão de bloqueio. */
  rate_limited?: boolean;
  /** true quando o servidor recusou contar a falha por falta da senha. */
  sem_senha?: boolean;
}

export const AuthService = {
  async signIn(email: string, password: string) {
    // A.16.20: o balde do login existia e nenhum consumidor o usava. Ele
    // segura a rajada de tentativas (5 de uma vez, +1 a cada 10 s) antes de
    // cada chamada sair do navegador; a trava real de conta continua sendo o
    // check-login-lockout no servidor.
    if (!authLimiter.tryAcquire()) {
      throw new Error('Muitas tentativas de acesso. Aguarde alguns segundos e tente de novo.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  // Nao existe `resetPassword` aqui de proposito: troca de senha passa pela
  // solicitacao `request_password_reset` (RPC) e so a edge function
  // `approve-password-reset` dispara o e-mail, depois da aprovacao do gestor.
  // Um envio direto por este servico furava essa aprovacao.

  async getSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  async getUser() {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    return data.user;
  },

  // Security Helpers.
  // The client IP is no longer sent to the edge function — the server derives
  // it from the trusted x-forwarded-for/x-real-ip request headers instead of
  // trusting a self-reported value, which an attacker could spoof/rotate to
  // evade or weaponize IP-based lockout (see check-login-lockout/index.ts).
  async checkLockout(email: string): Promise<LockoutStatus> {
    try {
      const { data, error } = await supabase.functions.invoke('check-login-lockout', {
        body: { email, action: 'check' }
      });
      if (error) {
        // 429 = rate limit esgotado no gate pré-login. Um IP que saturou o
        // bucket de check-login-lockout é exatamente quem a allowlist deve
        // barrar (o gate limita ANTES da allowlist para não permitir varredura
        // de listUsers). Tratar como bloqueio em vez de fail-open — caso
        // contrário bastaria saturar o bucket para entrar de uma rede proibida.
        const status = (error as { context?: { status?: number } })?.context?.status;
        if (status === 429) {
          logger.warn('Lockout check rate-limited — treating as IP block', { error }, 'authService');
          return {
            locked: true,
            blocked_by_ip: true,
            // Sinaliza cota esgotada (não é decisão de bloqueio): o signIn recusa
            // novos logins, mas o re-gate de sessão existente NÃO desloga — a
            // sessão já emitida não deve ser revogada só porque a cota acabou.
            rate_limited: true,
            block_reason: 'Muitas tentativas a partir desta rede. Tente novamente em 1 minuto.',
            message: 'Muitas tentativas a partir desta rede. Tente novamente em 1 minuto.',
          };
        }
        logger.warn('Lockout check returned error — brute-force protection may be inactive', { error }, 'authService');
        return { locked: false };
      }
      return data;
    } catch (err) {
      logger.warn('Lockout check threw exception — brute-force protection may be inactive', { error: String(err) }, 'authService');
      return { locked: false };
    }
  },

  // A.15.41: gate pre-OAuth (Google). Antes de abrir a sessao no provedor nao
  // ha e-mail ainda — o servidor avalia IP bloqueado, allowlist global,
  // rate limit e geo-blocking (e-mail vazio em action=check). O re-gate
  // pos-login com o e-mail real continua no AuthProvider.
  async checkPreAuthGate(): Promise<LockoutStatus> {
    try {
      const { data, error } = await supabase.functions.invoke('check-login-lockout', {
        body: { email: '', action: 'check' },
      });
      if (error) {
        const status = (error as { context?: { status?: number } })?.context?.status;
        if (status === 429) {
          return {
            locked: true,
            rate_limited: true,
            block_reason: 'Muitas tentativas a partir desta rede. Tente novamente em 1 minuto.',
            message: 'Muitas tentativas a partir desta rede. Tente novamente em 1 minuto.',
          };
        }
        logger.warn('Pre-auth gate returned error — OAuth follows without geo/IP check', { error }, 'authService');
        return { locked: false };
      }
      return data;
    } catch (err) {
      logger.warn('Pre-auth gate threw exception — OAuth follows without geo/IP check', { error: String(err) }, 'authService');
      return { locked: false };
    }
  },

  // Etapa 058: o que impede um estranho de travar a conta alheia e a senha
  // enviada junto com a falha — a funcao confere no Supabase Auth que ela esta
  // mesmo errada antes de incrementar o contador. Sem a senha, a funcao
  // recusa (400). O navegador so tem a senha de quem acabou de digitar.
  async recordLoginAttempt(email: string, success: boolean, password?: string): Promise<LockoutStatus> {
    try {
      const { data, error } = await supabase.functions.invoke('check-login-lockout', {
        body: {
          email,
          action: success ? 'record_success' : 'record_server_failure',
          ...(success ? {} : { password }),
        }
      });
      // A funcao recusa a falha sem a senha (400). Um navegador que perdeu o
      // campo nao pode simplesmente deixar de contar: sem contagem o bloqueio
      // por tentativas fica inoperante, que era o bug (R2).
      if (error) {
        const status = (error as { context?: { status?: number } })?.context?.status;
        if (status === 400 && !success) {
          logger.warn('recordLoginAttempt recusou por falta de senha', { error }, 'authService');
          return { locked: false, sem_senha: true };
        }
        logger.warn('recordLoginAttempt returned error — attempt count may be inaccurate', { error }, 'authService');
        return { locked: false };
      }
      return data;
    } catch (err) {
      logger.warn('recordLoginAttempt threw exception — attempt count may be inaccurate', { error: String(err) }, 'authService');
      return { locked: false };
    }
  }
};
