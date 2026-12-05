import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTPMNotifications } from './useTPMNotifications';

const mocks = vi.hoisted(() => ({
  inserted: [] as Array<Record<string, unknown>>,
  invoked: [] as Array<{ name: string; body: Record<string, unknown> }>,
  sendNotification: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
  testFunction: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess, warning: mocks.toastWarning },
}));

vi.mock('@/features/notifications/hooks/usePushNotifications', () => ({
  usePushNotifications: () => ({
    permission: 'granted',
    isSupported: true,
    requestPermission: vi.fn(),
    sendNotification: mocks.sendNotification,
  }),
}));

vi.mock('@/features/notifications/hooks/useNotificationSounds', () => ({
  useNotificationSounds: () => ({ playAlertSound: vi.fn() }),
}));

vi.mock('@/lib/realtimeChannel', () => ({ useRealtimeChannel: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }) },
    functions: {
      invoke: vi.fn(async (name: string, opts: { body: Record<string, unknown> }) => {
        mocks.invoked.push({ name, body: opts.body });
        if (name === 'tpm-notification-test') return mocks.testFunction();
        return { data: { success: true }, error: null };
      }),
    },
    from: vi.fn((table: string) => {
      if (table === 'user_notification_settings') {
        return {
          select: vi.fn().mockResolvedValue({
            data: [{ user_id: 'user-2', email_enabled: true, whatsapp_enabled: true, push_enabled: true, machine_filters: [] }],
            error: null,
          }),
        };
      }
      if (table === 'machines') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { name: 'Maquina A', code: 'M1' }, error: null }),
        };
      }
      return {};
    }),
  },
}));

type TestResult = { success: boolean; needsValidation?: boolean; reason?: string };

const runTest = async (
  result: { current: ReturnType<typeof useTPMNotifications> },
  channel: 'email' | 'whatsapp' | 'push',
  force: boolean,
) => {
  let res: TestResult | undefined;
  await act(async () => {
    res = (await result.current.sendTestNotification('machine-1', channel, force)) as TestResult;
  });
  return res as TestResult;
};

describe('useTPMNotifications.sendTestNotification', () => {
  beforeEach(() => {
    mocks.invoked.length = 0;
    mocks.sendNotification.mockReset();
    mocks.toastError.mockClear();
    mocks.toastSuccess.mockClear();
    mocks.toastWarning.mockClear();
    // Padrão: provedor ausente. Cada teste que valida um caminho diferente
    // sobrescreve; mockReset zeraria o corpo do push abaixo.
    if (!mocks.testFunction.getMockImplementation()) {
      mocks.testFunction.mockResolvedValue({
        data: { ok: true, data: { success: false, reason: 'provider_not_configured', sent: 0 } },
        error: null,
      });
    }
    mocks.testFunction.mockClear();
  });

  it('pede o envio de teste real pela ponte autenticada, com canal e destinatários', async () => {
    const { result } = renderHook(() => useTPMNotifications());

    const res = await runTest(result, 'email', true);

    expect(mocks.invoked[0].name).toBe('tpm-notification-test');
    expect(mocks.invoked[0].body).toMatchObject({ channel: 'email', machine_id: 'machine-1' });
    expect((mocks.invoked[0].body as { recipient_ids: string[] }).recipient_ids).toEqual(['user-2']);
    expect(res.success).toBe(false);
    expect(res.reason).toBe('provider_not_configured');
    expect(mocks.toastError).toHaveBeenCalled();
    expect(mocks.sendNotification).not.toHaveBeenCalled();
    // A trilha de logs e a fila são escritas pela function, não pelo navegador.
    expect(mocks.invoked.some(i => i.name === 'security-alert')).toBe(false);
  });

  it('whatsapp sem provedor falha explícito em vez de fingir envio', async () => {
    const { result } = renderHook(() => useTPMNotifications());

    const res = await runTest(result, 'whatsapp', true);

    expect(mocks.invoked[0].name).toBe('tpm-notification-test');
    expect(mocks.invoked[0].body).toMatchObject({ channel: 'whatsapp' });
    expect(res.success).toBe(false);
    expect(res.reason).toBe('provider_not_configured');
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('sucesso real do provedor marca o teste como entregue', async () => {
    mocks.testFunction.mockResolvedValue({
      data: { ok: true, data: { success: true, sent: 1, recipients: ['operador@empresa.com'] } },
      error: null,
    });
    const { result } = renderHook(() => useTPMNotifications());

    const res = await runTest(result, 'email', true);

    expect(res.success).toBe(true);
    expect(mocks.toastSuccess).toHaveBeenCalled();
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('erro da ponte não vira sucesso', async () => {
    mocks.testFunction.mockResolvedValue({
      data: { ok: false, error: { code: 'no_recipient', message: 'Nenhum destinatário com e-mail cadastrado.' } },
      error: null,
    });
    const { result } = renderHook(() => useTPMNotifications());

    const res = await runTest(result, 'email', true);

    expect(res.success).toBe(false);
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('registra sucesso quando o push é entregue ao navegador', async () => {
    mocks.sendNotification.mockReturnValue({});
    const { result } = renderHook(() => useTPMNotifications());

    const res = await runTest(result, 'push', true);

    expect(mocks.invoked[0].body).toMatchObject({ channel: 'push', status: 'success' });
    expect(res.success).toBe(true);
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('registra falha quando o push não é entregue', async () => {
    mocks.sendNotification.mockReturnValue(null);
    const { result } = renderHook(() => useTPMNotifications());

    const res = await runTest(result, 'push', true);

    expect(mocks.invoked[0].body).toMatchObject({ channel: 'push', status: 'failure' });
    expect(res.success).toBe(false);
    expect(res.reason).toBe('push_not_delivered');
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('sem confirmação apenas lista destinatários, sem enviar nem registrar log', async () => {
    const { result } = renderHook(() => useTPMNotifications());

    const res = await runTest(result, 'push', false);

    expect(res.needsValidation).toBe(true);
    expect(mocks.invoked).toHaveLength(0);
    expect(mocks.sendNotification).not.toHaveBeenCalled();
  });
});