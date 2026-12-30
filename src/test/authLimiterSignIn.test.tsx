import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authLimiter } from '@/lib/rateLimiter';

// A.16.20: o balde de autenticacao existia na lib e nunca era consultado; a
// rajada de login ia direto para o servidor. O teste fixa o comportamento da
// instancia usada pelo AuthProvider.
describe('authLimiter (A.16.20)', () => {
  beforeEach(() => authLimiter.reset());

  it('libera a rajada inicial e corta a sexta tentativa seguida', () => {
    const resultados = Array.from({ length: 5 }, () => authLimiter.tryAcquire());
    expect(resultados).toEqual([true, true, true, true, true]);
    expect(authLimiter.tryAcquire()).toBe(false);
  });

  it('informa a espera em milissegundos quando esta travado', () => {
    for (let i = 0; i < 5; i++) authLimiter.tryAcquire();
    expect(authLimiter.tryAcquire()).toBe(false);
    expect(authLimiter.getWaitTime()).toBeGreaterThan(0);
  });

  it('recarrega devagar: 1 token a cada 10 segundos', () => {
    for (let i = 0; i < 5; i++) authLimiter.tryAcquire();
    const espera = authLimiter.getWaitTime();
    expect(espera).toBeGreaterThanOrEqual(9_000);
    expect(espera).toBeLessThanOrEqual(10_500);
  });
});
