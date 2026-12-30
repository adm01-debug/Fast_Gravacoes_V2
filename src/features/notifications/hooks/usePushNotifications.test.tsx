import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  upsert: vi.fn(),
  usuario: { id: 'user-1' } as { id: string } | null,
}));

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: mocks.usuario }) }));
vi.mock('@/lib/errorHandling', () => ({ createAppError: () => undefined }));
vi.mock('@/lib/navigation', () => ({ navigateTo: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }) }),
      upsert: (...args: unknown[]) => mocks.upsert(...args),
    }),
  },
}));

import { usePushNotifications } from './usePushNotifications';

function instalarAmbienteDePush(subscription: unknown) {
  const pushManager = { getSubscription: vi.fn().mockResolvedValue(subscription) };
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { ready: Promise.resolve({ pushManager }) },
    configurable: true,
  });
  vi.stubGlobal('Notification', {
    permission: 'default',
    requestPermission: vi.fn().mockResolvedValue('granted'),
  });
  return pushManager;
}

const assinatura = {
  endpoint: 'https://push.example/abc',
  toJSON: () => ({
    endpoint: 'https://push.example/abc',
    keys: { p256dh: 'chave-p256dh', auth: 'segredo-auth' },
  }),
};

describe('usePushNotifications.requestPermission', () => {
  beforeEach(() => {
    mocks.toast.mockReset();
    mocks.upsert.mockReset();
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.usuario = { id: 'user-1' };
    instalarAmbienteDePush(assinatura);
  });

  it('registra o aparelho em push_subscriptions quando o operador aceita o aviso', async () => {
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSupported).toBe(true));

    let aceitou = false;
    await act(async () => {
      aceitou = await result.current.requestPermission();
    });

    expect(aceitou).toBe(true);
    expect(mocks.upsert).toHaveBeenCalledWith(
      {
        user_id: 'user-1',
        endpoint: 'https://push.example/abc',
        p256dh: 'chave-p256dh',
        auth: 'segredo-auth',
      },
      { onConflict: 'user_id,endpoint' },
    );
    expect(result.current.isSubscribed).toBe(true);
  });

  it('avisa que o aparelho não foi registrado em vez de prometer alerta', async () => {
    mocks.upsert.mockResolvedValue({ error: { message: 'boom' } });
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSupported).toBe(true));

    await act(async () => {
      await result.current.requestPermission();
    });

    expect(result.current.isSubscribed).toBe(false);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'destructive' }),
    );
  });

  it('não grava inscrição quando não há usuário logado', async () => {
    mocks.usuario = null;
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSupported).toBe(true));

    await act(async () => {
      await result.current.requestPermission();
    });

    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});
