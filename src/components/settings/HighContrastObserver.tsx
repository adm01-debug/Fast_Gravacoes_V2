import { useEffect } from 'react';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';

/**
 * A.18.104: o alto contraste existia só por `prefers-contrast` do sistema.
 * Aqui a escolha manual do usuário vira a classe `.high-contrast` no <html>,
 * que o index.css aplica nos modos claro e escuro.
 */
export function HighContrastObserver() {
  const { preferences } = useUserPreferences();

  useEffect(() => {
    const raiz = document.documentElement;
    raiz.classList.toggle('high-contrast', preferences.highContrastEnabled);
    return () => raiz.classList.remove('high-contrast');
  }, [preferences.highContrastEnabled]);

  return null;
}
