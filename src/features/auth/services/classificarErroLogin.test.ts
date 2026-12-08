import { describe, it, expect } from 'vitest';
import { classificarErroLogin } from './classificarErroLogin';

describe('classificarErroLogin (Etapa 255)', () => {
  it('erro comum de credencial nao e bloqueio', () => {
    expect(classificarErroLogin({})).toEqual({ kind: 'credentials', minutes: 0, permanent: false });
    expect(classificarErroLogin(null)).toEqual({ kind: 'credentials', minutes: 0, permanent: false });
  });

  it('conta bloqueada depois de 5 tentativas informa o prazo', () => {
    expect(classificarErroLogin({ isLockout: true, remainingMinutes: 7 })).toEqual({
      kind: 'lockout',
      minutes: 7,
      permanent: false,
    });
  });

  it('sem remainingMinutes cai para lockoutMinutes, e sem nenhum fica 0', () => {
    expect(classificarErroLogin({ isLockout: true, lockoutMinutes: 15 }).minutes).toBe(15);
    expect(classificarErroLogin({ isLockout: true }).minutes).toBe(0);
  });

  it('regiao bloqueada vence o prazo: esperar nao resolve', () => {
    const d = classificarErroLogin({ isLockout: true, geoBlocked: true, remainingMinutes: 10 });
    expect(d.kind).toBe('geo-blocked');
    expect(d.permanent).toBe(true);
  });

  it('IP bloqueado vence o prazo e perde para geo (decisao do administrador)', () => {
    expect(classificarErroLogin({ isLockout: true, blockedByIp: true, lockoutMinutes: 30 })).toEqual({
      kind: 'ip-blocked',
      minutes: 0,
      permanent: true,
    });
    expect(classificarErroLogin({ isLockout: true, blockedByIp: true, geoBlocked: true }).kind).toBe('geo-blocked');
  });

  it('geo e IP so valem com isLockout: nao mascaram senha errada', () => {
    expect(classificarErroLogin({ geoBlocked: true }).kind).toBe('credentials');
    expect(classificarErroLogin({ blockedByIp: true }).kind).toBe('credentials');
  });
});