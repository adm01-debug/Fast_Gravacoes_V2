/**
 * Preferência de vibração do usuário (A.18.111).
 *
 * Mesma fonte do som: `user-preferences` no localStorage, gravada pelo
 * UserPreferencesContext e pelo painel de Configurações. Chave ausente vale
 * como ligada, preservando o comportamento anterior para quem nunca escolheu.
 */
export const HAPTIC_PREFERENCE_EVENT = 'user-preferences-changed';

export function isHapticEnabled(): boolean {
  try {
    const raw = localStorage.getItem('user-preferences');
    if (!raw) return true;
    const prefs = JSON.parse(raw) as Record<string, unknown>;
    return prefs.hapticEnabled !== false;
  } catch {
    return true;
  }
}

/** Grava a escolha mantendo as demais preferências intactas. */
export function saveHapticEnabled(enabled: boolean): void {
  try {
    const raw = localStorage.getItem('user-preferences');
    const prefs = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    localStorage.setItem(
      'user-preferences',
      JSON.stringify({ ...prefs, hapticEnabled: enabled })
    );
  } catch {
    // storage indisponível — a escolha vale só para esta sessão
  }
  try {
    window.dispatchEvent(new CustomEvent(HAPTIC_PREFERENCE_EVENT));
  } catch {
    // ambiente sem window (teste/SSR)
  }
}
