import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';

const add = vi.fn();
const handlers: Array<(payload: unknown) => void> = [];
const channelTables: string[] = [];

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/contexts/NotificationsContext', () => ({
  useNotificationsContext: () => ({ add }),
}));
vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: (name: string, specs: Array<{ table?: string }>, cb: (p: unknown) => void) => {
    handlers.push(cb);
    channelTables.push(specs[0]?.table ?? '');
    void name;
  },
}));

import { InAppNotificationWatcher } from './InAppNotificationWatcher';

function disparar(canal: number, payload: unknown) {
  handlers[canal](payload);
}

describe('InAppNotificationWatcher', () => {
  beforeEach(() => {
    handlers.length = 0;
    channelTables.length = 0;
    add.mockClear();
  });

  it('assina jobs do operador, alertas de eficiência e alertas de manutenção', () => {
    render(<InAppNotificationWatcher />);
    expect(channelTables).toEqual(['jobs', 'efficiency_alert_history', 'maintenance_alerts']);
  });

  it('notifica mudança de status do job do operador', () => {
    render(<InAppNotificationWatcher />);
    disparar(0, {
      old: { id: 7, status: 'queue' },
      new: { id: 7, status: 'production', order_number: 'OS-1', client: 'ACME', product: 'Caneca' },
    });
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ title: 'Produção Iniciada', message: 'OS-1 entrou em produção' }));
  });

  it('destaca atraso e conclusão do job', () => {
    render(<InAppNotificationWatcher />);
    disparar(0, {
      old: { id: 8, status: 'production' },
      new: { id: 8, status: 'delayed', order_number: 'OS-2', client: 'Beta' },
    });
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ title: 'Job Atrasado!', type: 'warning', href: '/alerts' }));

    disparar(0, {
      old: { id: 9, status: 'production' },
      new: { id: 9, status: 'finished', order_number: 'OS-3', product: 'Xícara' },
    });
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ title: 'Produção Finalizada', message: 'OS-3 - Xícara concluído' }));
  });

  it('ignora payload sem mudança de status e eventos repetidos', () => {
    render(<InAppNotificationWatcher />);
    disparar(0, { old: { id: 10, status: 'queue' }, new: { id: 10, status: 'queue' } });
    expect(add).not.toHaveBeenCalled();

    const evento = { old: { id: 11, status: 'queue' }, new: { id: 11, status: 'ready', order_number: 'OS-4' } };
    disparar(0, evento);
    disparar(0, evento);
    expect(add).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ title: 'Status Atualizado' }));
  });

  it('classifica alerta de eficiência crítico como erro', () => {
    render(<InAppNotificationWatcher />);
    disparar(1, { new: { id: 'a1', title: 'OEE baixo', description: 'Linha 3', severity: 'critical' } });
    expect(add).toHaveBeenCalledWith({ title: 'OEE baixo', message: 'Linha 3', type: 'error', href: '/alerts' });
  });

  it('encaminha alerta de manutenção para a tela de TPM', () => {
    render(<InAppNotificationWatcher />);
    disparar(2, { new: { message: 'Trocar rolamento' } });
    expect(add).toHaveBeenCalledWith({ title: 'Alerta de Manutenção', message: 'Trocar rolamento', type: 'warning', href: '/tpm' });
  });
});
