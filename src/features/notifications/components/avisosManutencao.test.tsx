import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TPMNotificationPreferencesCard } from '@/components/settings/TPMNotificationPreferencesCard';
import { __resetRealtimeRegistryForTests } from '@/lib/realtimeChannel';
import { useTPMNotifications, __resetAlertasJaAvisados } from '../hooks/useTPMNotifications';
import { NotificationIntegrator } from './NotificationIntegrator';

// Hooks reais de push, de TPM e de canal compartilhado: só o websocket, o banco,
// o som e a API Notification do navegador são simulados.
const mocks = vi.hoisted(() => ({
  som: vi.fn(),
  usuario: { id: 'user-1' },
  assinantes: [] as Array<{ filtro: { table?: string; event?: string }; fn: (p: unknown) => void }>,
}));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: mocks.usuario }) }));
vi.mock('@/features/production', () => ({ useOEEAlerts: () => {} }));
vi.mock('@/features/notifications/hooks/useGoalAlerts', () => ({ useGoalAlerts: () => {} }));
vi.mock('@/features/notifications/hooks/useNotificationSounds', () => ({
  useNotificationSounds: () => ({ playAlertSound: mocks.som }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: () => {
      const canal = {
        on: (_tipo: string, filtro: { table?: string; event?: string }, fn: (p: unknown) => void) => {
          mocks.assinantes.push({ filtro, fn });
          return canal;
        },
        subscribe: () => canal,
      };
      return canal;
    },
    removeChannel: () => {},
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { id: 'm-1', name: 'Prensa 1', code: 'P1' }, error: null }),
          limit: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

class NotificacaoFalsa {
  static permission: NotificationPermission = 'granted';
  static criadas: string[] = [];
  onclick: (() => void) | null = null;
  constructor(titulo: string) {
    NotificacaoFalsa.criadas.push(titulo);
  }
  close() {}
}

/** Representa o TPMDashboard e o TPMNotificationSettings, que também usam o hook. */
function OutraTela() {
  useTPMNotifications();
  return null;
}

const montar = () =>
  render(
    <>
      <NotificationIntegrator />
      <TPMNotificationPreferencesCard />
      <OutraTela />
      <OutraTela />
    </>,
  );

const alerta = (alert_type: string, id = 'a-1') => ({ id, machine_id: 'm-1', alert_type, message: 'Teste' });

const emitir = async (registro: ReturnType<typeof alerta>, eventType = 'INSERT') => {
  await act(async () => {
    for (const { filtro, fn } of mocks.assinantes) {
      if (filtro.table !== 'maintenance_alerts') continue;
      if (filtro.event === '*' || filtro.event === eventType) fn({ eventType, new: registro });
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

describe('avisos de manutenção no navegador', () => {
  beforeEach(() => {
    __resetRealtimeRegistryForTests();
    __resetAlertasJaAvisados();
    localStorage.clear();
    mocks.assinantes.length = 0;
    mocks.som.mockClear();
    NotificacaoFalsa.permission = 'granted';
    NotificacaoFalsa.criadas = [];
    vi.stubGlobal('Notification', NotificacaoFalsa);
    Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
  });

  it('um alerta gera uma notificação e um som, com todos os consumidores montados', async () => {
    montar();

    await emitir(alerta('overdue'));

    expect(NotificacaoFalsa.criadas).toHaveLength(1);
    expect(mocks.som).toHaveBeenCalledTimes(1);
  });

  it('aviso desligado no cartão deixa de disparar sem recarregar', async () => {
    montar();

    fireEvent.click(screen.getByRole('switch', { name: /atrasada/i }));
    await emitir(alerta('overdue'));
    expect(NotificacaoFalsa.criadas).toHaveLength(0);
    expect(mocks.som).not.toHaveBeenCalled();

    await emitir(alerta('critical', 'a-2'));
    expect(NotificacaoFalsa.criadas).toHaveLength(1);
  });

  it('som desligado no cartão mantém a notificação e silencia sem recarregar', async () => {
    montar();

    fireEvent.click(screen.getByRole('switch', { name: /^Som/ }));
    await emitir(alerta('critical'));

    expect(NotificacaoFalsa.criadas).toHaveLength(1);
    expect(mocks.som).not.toHaveBeenCalled();
  });

  it('resolver ou marcar como lido um alerta não avisa de novo', async () => {
    montar();

    await emitir(alerta('overdue'), 'UPDATE');

    expect(NotificacaoFalsa.criadas).toHaveLength(0);
    expect(mocks.som).not.toHaveBeenCalled();
  });

  it('permissão concedida depois de a tela montar já vale para o próximo alerta', async () => {
    NotificacaoFalsa.permission = 'default';
    montar();
    NotificacaoFalsa.permission = 'granted';

    await emitir(alerta('due'));

    expect(NotificacaoFalsa.criadas).toHaveLength(1);
  });
});
