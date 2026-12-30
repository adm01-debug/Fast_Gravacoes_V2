import { describe, it, expect, vi, beforeEach } from 'vitest';

const upsert = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({ upsert: (...args: unknown[]) => upsert(...args) }),
  },
}));

import { registrarAssinaturaPush, VAPID_PUBLIC_KEY } from './registrarAssinaturaPush';

function instalarPushManager(subscription: unknown, novaSubscription?: unknown) {
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(subscription),
    subscribe: vi.fn().mockResolvedValue(novaSubscription ?? subscription),
  };
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { ready: Promise.resolve({ pushManager }) },
    configurable: true,
  });
  (window as unknown as { PushManager: unknown }).PushManager = function PushManager() {};
  return pushManager;
}

function assinaturaJson(extra: Record<string, unknown> = {}) {
  return {
    endpoint: 'https://push.example/abc',
    keys: { p256dh: 'chave-p256dh', auth: 'segredo-auth' },
    toJSON: () => ({
      endpoint: 'https://push.example/abc',
      keys: { p256dh: 'chave-p256dh', auth: 'segredo-auth' },
      ...extra,
    }),
  };
}

describe('registrarAssinaturaPush', () => {
  beforeEach(() => {
    upsert.mockReset();
    upsert.mockResolvedValue({ error: null });
    delete (window as unknown as { PushManager?: unknown }).PushManager;
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true });
  });

  it('grava a inscrição do aparelho em push_subscriptions', async () => {
    instalarPushManager(assinaturaJson());

    const ok = await registrarAssinaturaPush('user-1');

    expect(ok).toBe(true);
    expect(upsert).toHaveBeenCalledWith(
      {
        user_id: 'user-1',
        endpoint: 'https://push.example/abc',
        p256dh: 'chave-p256dh',
        auth: 'segredo-auth',
      },
      { onConflict: 'user_id,endpoint' },
    );
  });

  it('reaproveita a inscrição que o navegador já tem em vez de criar outra', async () => {
    const pushManager = instalarPushManager(assinaturaJson());

    await registrarAssinaturaPush('user-1');

    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('cria a inscrição com a chave VAPID quando o aparelho ainda não tem uma', async () => {
    const pushManager = instalarPushManager(null, assinaturaJson());

    await registrarAssinaturaPush('user-1');

    expect(pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true, applicationServerKey: expect.any(ArrayBuffer) }),
    );
    expect(VAPID_PUBLIC_KEY.length).toBeGreaterThan(80);
  });

  it('devolve false quando o aparelho não suporta push', async () => {
    const ok = await registrarAssinaturaPush('user-1');

    expect(ok).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('devolve false quando o banco recusa a gravação', async () => {
    instalarPushManager(assinaturaJson());
    upsert.mockResolvedValue({ error: { message: 'rls' } });

    const ok = await registrarAssinaturaPush('user-1');

    expect(ok).toBe(false);
  });

  it('recusa uma inscrição sem as chaves que o envio precisa', async () => {
    instalarPushManager({ toJSON: () => ({ endpoint: 'https://push.example/abc' }) });

    await expect(registrarAssinaturaPush('user-1')).rejects.toThrow();
    expect(upsert).not.toHaveBeenCalled();
  });
});