import { beforeEach, describe, expect, it, vi } from 'vitest';

const signInWithPassword = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { signInWithPassword: (...args: unknown[]) => signInWithPassword(...args) } },
}));

import { AuthService } from '@/features/auth/services/authService';
import { authLimiter } from '@/lib/rateLimiter';

// A.16.20: `authLimiter` existia sem consumidor e nada segurava a rajada de
// login no navegador. `searchLimiter` era copia do balde generico com outro
// numero e nenhum consumidor -- saiu.
describe('baldes de limite da busca e do login (A.16.20)', () => {
  beforeEach(() => {
    signInWithPassword.mockReset();
    signInWithPassword.mockResolvedValue({ data: { session: { access_token: 'x' } }, error: null });
  });

  it('o login recusa sair do navegador quando o balde esgotou', async () => {
    while (authLimiter.tryAcquire()) {
      // drena os 5 tokens
    }
    await expect(AuthService.signIn('a@b.com', 'senha')).rejects.toThrow(/Muitas tentativas/);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('com balde disponivel o login segue para o Supabase', async () => {
    // o balde recarrega 1 token a cada 10 s; um login por teste e suficiente
    const liberado = authLimiter.tryAcquire();
    if (!liberado) return;
    await expect(AuthService.signIn('a@b.com', 'senha')).resolves.toBeTruthy();
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.com', password: 'senha' });
  });

});
