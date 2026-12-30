import { describe, it, expect } from 'vitest';
import type { NotificationPreferences } from '../hooks/useNotificationPreferences';
import {
  filterByPreferences,
  isNotificationVisible,
  notificationCategoryOf,
} from './notificationsListFilter';

function prefs(overrides: Partial<Record<string, Partial<NotificationPreferences['categories'][number]['channels']>>> = {}): NotificationPreferences {
  const base = [
    { id: 'job_status', label: 'Job', enabled: true, channels: { email: false, push: true, inApp: true } },
    { id: 'alerts', label: 'Alertas', enabled: true, channels: { email: true, push: true, inApp: true } },
    { id: 'maintenance', label: 'Manutenção', enabled: true, channels: { email: true, push: true, inApp: true } },
    { id: 'operator', label: 'Operador', enabled: true, channels: { email: false, push: false, inApp: true } },
  ].map((c) => ({ ...c, channels: { ...c.channels, ...(overrides[c.id] ?? {}) } }));

  return {
    categories: base,
    dnd: { enabled: false, startHour: 22, startMinute: 0, endHour: 7, endMinute: 0, days: [0] },
    digest: { enabled: false, frequency: 'daily', hour: 8 },
    groupSimilar: true,
    soundEnabled: true,
    vibrationEnabled: true,
    realtimeAlerts: {
      delayedJobs: true,
      lowBuffer: true,
      criticalBuffer: true,
      bottleneck: true,
      statusChanges: false,
      productionComplete: false,
      goalAlerts: true,
      oeeAlerts: true,
    },
  };
}

describe('preferências de notificação (etapa 198)', () => {
  it('mapeia tipo e alerta de rotina para a categoria certa', () => {
    expect(notificationCategoryOf({ type: 'maintenance' })).toBe('maintenance');
    expect(notificationCategoryOf({ type: 'alert' })).toBe('alerts');
    expect(notificationCategoryOf({ type: 'alert', metadata: { type: 'cron_health' } })).toBe('alerts');
    expect(notificationCategoryOf({ type: 'prediction' })).toBe('operator');
    expect(notificationCategoryOf({ type: 'summary' })).toBeNull();
  });

  it('esconde a notificação quando o canal "App" da categoria é desligado', () => {
    const p = prefs({ maintenance: { inApp: false } });
    expect(isNotificationVisible({ type: 'maintenance' }, p)).toBe(false);
    expect(isNotificationVisible({ type: 'alert' }, p)).toBe(true);
  });

  it('mantém visível o que não tem categoria mapeada', () => {
    expect(isNotificationVisible({ type: 'summary' }, prefs())).toBe(true);
    expect(isNotificationVisible({ type: 'personal' }, prefs())).toBe(true);
  });

  it('filtra a lista preservando a ordem', () => {
    const list = [
      { id: '1', type: 'alert' as const },
      { id: '2', type: 'maintenance' as const },
      { id: '3', type: 'summary' as const },
    ];
    const result = filterByPreferences(list, prefs({ maintenance: { inApp: false } }));
    expect(result.map((n) => n.id)).toEqual(['1', '3']);
  });
});
