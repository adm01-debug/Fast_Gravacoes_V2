/**
 * Etapa 255: classifica o erro de `signIn` para a mensagem que o operador ve.
 *
 * O bloqueio de conta, de rede e de regiao chegam todos como `isLockout`, e a
 * tela tratava isso inline — sem teste e repetindo a ordem das condicoes. A
 * ordem importa: geo e IP sao decisao do administrador (nao adianta esperar),
 * conta bloqueada melhora sozinha com o prazo.
 */

export type AuthErrorKind = 'geo-blocked' | 'ip-blocked' | 'lockout' | 'credentials';

export interface AuthErrorLike {
  isLockout?: boolean;
  blockedByIp?: boolean;
  geoBlocked?: boolean;
  remainingMinutes?: number;
  lockoutMinutes?: number;
}

export interface AuthErrorDecision {
  kind: AuthErrorKind;
  minutes: number;
  /** Bloqueio que o usuario nao resolve esperando. */
  permanent: boolean;
}

export function classificarErroLogin(error: AuthErrorLike | null | undefined): AuthErrorDecision {
  const e = error ?? {};
  if (!e.isLockout) return { kind: 'credentials', minutes: 0, permanent: false };
  if (e.geoBlocked) return { kind: 'geo-blocked', minutes: 0, permanent: true };
  if (e.blockedByIp) return { kind: 'ip-blocked', minutes: 0, permanent: true };
  const minutos = e.remainingMinutes || e.lockoutMinutes || 0;
  return { kind: 'lockout', minutes: minutos, permanent: false };
}