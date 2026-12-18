import type { NotificationPreferences } from '../hooks/useNotificationPreferences';

/** Campos da notificação que decidem visibilidade. */
export interface PreferenceFilterable {
  type: 'maintenance' | 'prediction' | 'summary' | 'personal' | 'alert';
  metadata?: Record<string, unknown>;
}

/**
 * Etapa 198 — mapeia a notificação da lista para a categoria de preferência.
 * `null` significa "sem categoria": aparece sempre, porque não há preferência
 * que a esconda (ex.: resumo diário e avisos pessoais).
 */
export function notificationCategoryOf(notification: PreferenceFilterable): string | null {
  const metadataType = String(notification.metadata?.type ?? '');
  if (metadataType.startsWith('cron_')) return 'alerts';

  switch (notification.type) {
    case 'maintenance':
      return 'maintenance';
    case 'alert':
      return 'alerts';
    case 'prediction':
      return 'operator';
    default:
      return null;
  }
}

/** Uma notificação aparece se a categoria existe e o canal "App" está ligado. */
export function isNotificationVisible(
  notification: PreferenceFilterable,
  preferences: NotificationPreferences,
): boolean {
  const categoryId = notificationCategoryOf(notification);
  if (!categoryId) return true;
  const category = preferences.categories.find((c) => c.id === categoryId);
  if (!category || !category.enabled) return false;
  return category.channels.inApp;
}

/** Filtro pronto para `array.filter`. */
export function filterByPreferences<T extends PreferenceFilterable>(
  notifications: T[],
  preferences: NotificationPreferences,
): T[] {
  return notifications.filter((n) => isNotificationVisible(n, preferences));
}
