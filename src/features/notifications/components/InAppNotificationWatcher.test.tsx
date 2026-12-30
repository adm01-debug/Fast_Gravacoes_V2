import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { InAppNotificationWatcher } from './InAppNotificationWatcher';

// A.10.33: o watcher liga tres canais realtime ao NotificationsContext.
const { canais, add, usuario } = vi.hoisted(() => ({
  canais: new Map<string, (payload: unknown) => void>(),
  add: vi.fn(),
  usuario: { id: undefined as string | undefined },
}));

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: (name: string, _specs: unknown, cb: (payload: unknown) => void) => {
    canais.set(name, cb);
  },
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: usuario.id ? { id: usuario.id } : null }) }));
vi.mock('@/contexts/NotificationsContext', () => ({ useNotificationsContext: () => ({ add }) }));

const disparar = (canal: string, payload: unknown) => canais.get(canal)!(payload);

describe('InAppNotificationWatcher (A.10.33)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    canais.clear();
    usuario.id = 'op-1';
  });

  it('assina os canais de jobs, alertas de eficiencia e manutencao', () => {
    render(<InAppNotificationWatcher />);
    expect([...canais.keys()]).toEqual([
      'inapp-job-notifications',
      'inapp-efficiency-alerts',
      'inapp-maintenance-alerts',
    ]);
  });

  it('sem usuario logado ignora mudancas de job', () => {
    usuario.id = undefined;
    render(<InAppNotificationWatcher />);
    disparar('inapp-job-notifications', {
      old: { status: 'queue' },
      new: { id: 'j1', status: 'delayed', order_number: 'OS-1', client: 'Cliente A' },
    });
    expect(add).not.toHaveBeenCalled();
  });

  it('job atrasado vira notificacao de aviso e nao duplica o mesmo evento', () => {
    render(<InAppNotificationWatcher />);
    const payload = {
      old: { status: 'queue' },
      new: { id: 'j1', status: 'delayed', order_number: 'OS-1', client: 'Cliente A' },
    };
    disparar('inapp-job-notifications', payload);
    disparar('inapp-job-notifications', payload);

    expect(add).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith({
      title: 'Job Atrasado!',
      message: 'OS-1 - Cliente A está atrasado',
      type: 'warning',
      href: '/alerts',
    });
  });

  it('finalizado e producao iniciada tem titulos e tipos proprios', () => {
    render(<InAppNotificationWatcher />);
    disparar('inapp-job-notifications', {
      old: { status: 'production' },
      new: { id: 'j2', status: 'finished', order_number: 'OS-2', product: 'Caneca' },
    });
    disparar('inapp-job-notifications', {
      old: { status: 'ready' },
      new: { id: 'j3', status: 'production', order_number: 'OS-3' },
    });

    expect(add).toHaveBeenNthCalledWith(1, {
      title: 'Produção Finalizada',
      message: 'OS-2 - Caneca concluído',
      type: 'success',
    });
    expect(add).toHaveBeenNthCalledWith(2, {
      title: 'Produção Iniciada',
      message: 'OS-3 entrou em produção',
      type: 'info',
    });
  });

  it('status intermediario traduz os rotulos e ignora quando nada mudou', () => {
    render(<InAppNotificationWatcher />);
    disparar('inapp-job-notifications', {
      old: { status: 'production' },
      new: { id: 'j4', status: 'production', order_number: 'OS-4' },
    });
    expect(add).not.toHaveBeenCalled();

    disparar('inapp-job-notifications', {
      old: { status: 'queue' },
      new: { id: 'j4', status: 'ready', order_number: 'OS-4' },
    });
    expect(add).toHaveBeenCalledWith({
      title: 'Status Atualizado',
      message: 'OS-4: Na Fila → No Jeito',
      type: 'info',
    });
  });

  it('alerta de eficiencia critico vira erro e e deduplicado por id', () => {
    render(<InAppNotificationWatcher />);
    const alerta = { id: 'a1', title: 'OEE caiu', description: 'Linha 2', severity: 'critical' };
    disparar('inapp-efficiency-alerts', { new: alerta });
    disparar('inapp-efficiency-alerts', { new: alerta });

    expect(add).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith({
      title: 'OEE caiu',
      message: 'Linha 2',
      type: 'error',
      href: '/alerts',
    });

    disparar('inapp-efficiency-alerts', { new: { id: 'a2', title: 'Atencao', description: 'x', severity: 'low' } });
    expect(add).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'warning', href: '/alerts' }),
    );
  });

  it('alerta de manutencao leva para o TPM', () => {
    render(<InAppNotificationWatcher />);
    disparar('inapp-maintenance-alerts', { new: { message: 'Troca de oleo' } });
    expect(add).toHaveBeenCalledWith({
      title: 'Alerta de Manutenção',
      message: 'Troca de oleo',
      type: 'warning',
      href: '/tpm',
    });
  });
});
