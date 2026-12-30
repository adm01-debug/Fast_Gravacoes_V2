import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const insertMock = vi.fn();
const getSessionMock = vi.fn();
type AuthCallback = (event: string, session: { user?: { id?: string } } | null) => void;
const authListeners: AuthCallback[] = [];
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({ insert: insertMock })),
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
      onAuthStateChange: (cb: AuthCallback) => {
        authListeners.push(cb);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  },
}));

import { logger } from './logger';

async function logar(mensagem: string) {
  logger.error(mensagem);
  await vi.advanceTimersByTimeAsync(2100);
  return insertMock.mock.calls[insertMock.mock.calls.length - 1][0][0];
}

describe('logger — user_id acompanha a sessão (A.20.61)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    insertMock.mockReset();
    insertMock.mockResolvedValue({ error: null });
    getSessionMock.mockReset();
    // O logger é módulo único: limpa o cache de sessão deixado pelo teste anterior.
    authListeners.forEach((cb) => cb('SIGNED_OUT', null));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('não carimba o usuário antigo depois de logout e usa o novo após troca de conta', async () => {
    getSessionMock.mockResolvedValue({ data: { session: { user: { id: 'user-A' } } } });
    expect((await logar('falha da conta A')).user_id).toBe('user-A');
    expect(authListeners.length).toBe(1);

    // Logout: o supabase emite SIGNED_OUT; o cache não pode manter user-A.
    authListeners.forEach((cb) => cb('SIGNED_OUT', null));
    getSessionMock.mockResolvedValue({ data: { session: null } });
    expect((await logar('falha depois do logout')).user_id ?? null).toBeNull();

    // Nova conta: o id carimbado passa a ser o da sessão nova.
    authListeners.forEach((cb) => cb('SIGNED_IN', { user: { id: 'user-B' } }));
    expect((await logar('falha da conta B')).user_id).toBe('user-B');
    expect(getSessionMock).not.toHaveBeenCalledTimes(3);
  });

  it('atualiza o carimbo quando a sessão troca de usuário sem passar por logout', async () => {
    getSessionMock.mockResolvedValue({ data: { session: { user: { id: 'user-A' } } } });
    expect((await logar('primeira')).user_id).toBe('user-A');

    authListeners.forEach((cb) => cb('SIGNED_IN', { user: { id: 'user-C' } }));
    expect((await logar('segunda')).user_id).toBe('user-C');
  });
});