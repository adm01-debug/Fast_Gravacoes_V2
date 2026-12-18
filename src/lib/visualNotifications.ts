/** Disparado por quem grava `app-settings-<uid>` na própria aba. */
export const APP_SETTINGS_CHANGED_EVENT = 'app-settings-changed';

/**
 * Respeita o opt-out de avisos visuais: lê `notifications` em
 * `app-settings-<uid>` (SettingsPage), mesmo padrão de desligamento que
 * `isSoundEnabled()` (src/lib/soundFeedback.ts) usa para o som. A chave é por
 * usuário: sem identificador não há preferência de conta para ler e os avisos
 * ficam ligados.
 */
export function areVisualNotificationsEnabled(userId: string | null | undefined): boolean {
  if (!userId) return true;
  try {
    const settings = JSON.parse(localStorage.getItem(`app-settings-${userId}`) ?? '{}');
    if (settings.notifications === false) return false;
  } catch {
    // storage indisponível ou JSON inválido — mantém os avisos ligados
  }
  return true;
}
