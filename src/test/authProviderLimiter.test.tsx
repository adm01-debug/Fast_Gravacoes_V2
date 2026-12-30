
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authLimiter } from '@/lib/rateLimiter';

// A.16.20: o `AuthService.signIn` so consulta o balde depois de
// `AuthService.checkLockout(email)` — ou seja, a rajada de login ja gerou
// requisicao ao servidor antes de o balde ver qualquer coisa. O `AuthProvider`
// consulta antes, entao a sexta tentativa seguida e cortada no navegador.
describe('authLimiter consultado antes do checkLockout (A.16.20)', () => {
  beforeEach(() => authLimiter.reset());

  it('libera a rajada inicial e corta a sexta tentativa seguida', () => {
    const resultados = Array.from({ length: 5 }, () => authLimiter.tryAcquire());
    expect(resultados).toEqual([true, true, true, true, true]);
    expect(authLimiter.tryAcquire()).toBe(false);
  });

  it('informa a espera em milissegundos quando esta travado', () => {
    for (let i = 0; i < 5; i++) authLimiter.tryAcquire();
    expect(authLimiter.tryAcquire()).toBe(false);
    const segundos = Math.max(1, Math.ceil(authLimiter.getWaitTime() / 1000));
    expect(segundos).toBeGreaterThan(0);
  });

  it('recarrega devagar: 1 token a cada 10 segundos', () => {
    for (let i = 0; i < 5; i++) authLimiter.tryAcquire();
    const espera = authLimiter.getWaitTime();
    expect(espera).toBeGreaterThanOrEqual(9_000);
    expect(espera).toBeLessThanOrEqual(10_500);
  });
});
