import type { NotificationPreferences } from '../hooks/useNotificationPreferences';

/**
 * Etapa 198 — leitura de preferências fora de componente React.
 *
 * `useNotificationPreferences` é a fonte única das preferências, mas alguns
 * ouvintes de tempo real (fora do ciclo de render, em callbacks de socket)
 * precisam decidir na hora se disparam o aviso. Antes eles liam
 * `localStorage['notification-preferences']` cru, em um formato próprio
 * (`delayedJobs`, `bottleneck`, `oeeAlerts`...) que não é o gravado pelo hook —
 * ou seja, a preferência escolhida na tela nunca chegava neles.
 *
 * Este módulo expõe uma cópia sincronizada das preferências atuais. O hook
 * publica uma vez e todos leem pela mesma API.
 */

let current: NotificationPreferences | null = null;
const listeners = new Set<() => void>();

export function publishPreferences(preferences: NotificationPreferences): void {
  current = preferences;
  for (const listener of listeners) listener();
}

export function getCurrentPreferences(): NotificationPreferences | null {
  return current;
}

export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Avisos acionados fora do React (tempo real). Sem preferência publicada, tudo ligado. */
export function isRealtimeAlertEnabled(
  key: keyof NotificationPreferences['realtimeAlerts'],
): boolean {
  if (!current) return true;
  return current.realtimeAlerts[key];
}
