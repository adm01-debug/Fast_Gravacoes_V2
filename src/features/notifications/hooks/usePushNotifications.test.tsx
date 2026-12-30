import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  registrarAssinaturaPush: vi.fn(),
  toast: vi.fn(),
  usuario: { id: 'user-1' } as { id: string } | null,
}));

vi.mock('../lib/registrarAssinaturaPush', () => ({
  registrarAssinaturaPush: mocks.registrarAssinaturaPush,
}));

vi.mock('sonner', () => {
  const fn = Object.assign((...a: unknown[]) => mocks.toast(...a), {
    error: (...a: unknown[]) => mocks.toast(...a),
    success: (...a: unknown[]) => mocks.toast(...a),
    warning: (...a: unknown[]) => mocks.toast(...a),
    info: (...a: unknown[]) => mocks.toast(...a),
    dismiss: vi.fn(),
  });
  return { toast: fn };
});

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: mocks.usuario }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          limit: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

import { usePushNotifications } from './usePushNotifications';

function instalarAmbienteDePush() {
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
  vi.stubGlobal('Notification', {
    permission: 'default',
    requestPermission: vi.fn().mockResolvedValue('granted'),
  });
}

describe('usePushNotifications.requestPermission', () => {
  beforeEach(() => {
    mocks.registrarAssinaturaPush.mockReset();
    mocks.registrarAssinaturaPush.mockResolvedValue(true);
    mocks.toast.mockReset();
    mocks.usuario = { id: 'user-1' };
    instalarAmbienteDePush();
  });

  it('registra o aparelho quando o operador aceita o aviso', async () => {
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSupported).toBe(true));

    let aceitou = false;
    await act(async () => {
      aceitou = await result.current.requestPermission();
    });

    expect(aceitou).toBe(true);
    expect(mocks.registrarAssinaturaPush).toHaveBeenCalledWith('user-1');
    await waitFor(() => expect(result.current.isSubscribed).toBe(true));
  });

  it('avisa que o aparelho não foi registrado em vez de prometer alerta', async () => {
    mocks.registrarAssinaturaPush.mockResolvedValue(false);
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSupported).toBe(true));

    await act(async () => {
      await result.current.requestPermission();
    });

    expect(mocks.registrarAssinaturaPush).toHaveBeenCalledWith('user-1');
    expect(result.current.isSubscribed).toBe(false);
    expect(mocks.toast).toHaveBeenCalledWith(
      'Permissão liberada, mas o aparelho não foi registrado',
      expect.objectContaining({ description: expect.any(String) }),
    );
  });

  it('não tenta registrar quando não há usuário logado', async () => {
    mocks.usuario = null;
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSupported).toBe(true));

    await act(async () => {
      await result.current.requestPermission();
    });

    expect(mocks.registrarAssinaturaPush).not.toHaveBeenCalled();
  });
});