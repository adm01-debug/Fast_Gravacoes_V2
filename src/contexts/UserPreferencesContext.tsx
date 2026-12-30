import { createContext, useContext, useState, useCallback, useEffect, useMemo, ReactNode } from 'react';
import { settingsSchema } from '@/schemas/settingsSchema';

interface UserPreferences {
  language: string;
  dateFormat: string;
  timeFormat: '12h' | '24h';
  dashboardLayout: string[];
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  hapticEnabled: boolean;
  /** A.18.109: atalhos de teclado podem ser desligados pelo usuário. */
  shortcutsEnabled: boolean;
  highContrastEnabled: boolean;
  compactMode: boolean;
  /** A.18.95: escala do texto base do sistema inteiro. */
  fontScale: 'padrao' | 'grande' | 'maior';
  /** A.18.108: minutos de inatividade antes de avisar/encerrar a sessão. */
  sessionTimeout: number;
}

const defaultPreferences: UserPreferences = {
  language: 'pt-BR',
  dateFormat: 'dd/MM/yyyy',
  timeFormat: '24h',
  dashboardLayout: [],
  notificationsEnabled: true,
  soundEnabled: true,
  hapticEnabled: true,
  shortcutsEnabled: true,
  highContrastEnabled: false,
  compactMode: false,
  fontScale: 'padrao',
  sessionTimeout: 30,
};

interface UserPreferencesContextType {
  preferences: UserPreferences;
  updatePreference: <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => void;
  resetPreferences: () => void;
}

const UserPreferencesContext = createContext<UserPreferencesContextType | undefined>(undefined);

/** Le o que esta gravado no storage e devolve o conjunto completo de preferencias. */
function readStoredPreferences(): UserPreferences | null {
  try {
    const stored = localStorage.getItem('user-preferences');
    if (!stored) return null;
    const raw = JSON.parse(stored) as Record<string, unknown>;
    // Preferencia gravada pode estar corrompida (versao antiga, edicao manual).
    // Settings valida campo a campo; layout fica fora do schema e e preservado se for lista.
    const parsed = settingsSchema.partial().safeParse(raw);
    const layout = Array.isArray(raw.dashboardLayout)
      ? (raw.dashboardLayout as unknown[]).filter((w): w is string => typeof w === 'string')
      : defaultPreferences.dashboardLayout;
    return {
      ...defaultPreferences,
      ...(parsed.success ? parsed.data : {}),
      dashboardLayout: layout,
    };
  } catch {
    return null;
  }
}

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<UserPreferences>(
    () => readStoredPreferences() ?? defaultPreferences,
  );

  const updatePreference = useCallback(<K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    setPreferences((prev) => {
      const next = { ...prev, [key]: value };
      try { localStorage.setItem('user-preferences', JSON.stringify(next)); } catch { /* noop */ }
      // A.18.111: avisa quem lê a preferência fora do contexto (ex.: vibração).
      if (key === 'hapticEnabled') {
        try { window.dispatchEvent(new CustomEvent('user-preferences-changed')); } catch { /* noop */ }
      }
      return next;
    });
  }, []);

  // A.18.111 / A.18.150: outra origem (hook de vibração, outra aba) pode gravar
  // a preferência. Antes só a vibração era propagada; agora vale para tema,
  // som, densidade, escala de fonte e o resto do conjunto.
  useEffect(() => {
    const recarregar = () => {
      const stored = readStoredPreferences();
      if (!stored) return;
      setPreferences((prev) => (JSON.stringify(prev) === JSON.stringify(stored) ? prev : stored));
    };
    window.addEventListener('storage', recarregar);
    window.addEventListener('user-preferences-changed', recarregar);
    return () => {
      window.removeEventListener('storage', recarregar);
      window.removeEventListener('user-preferences-changed', recarregar);
    };
  }, []);

  // A.18.84: densidade real — index.css reage a html[data-density="compact"].
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.density = preferences.compactMode ? 'compact' : 'comfortable';
  }, [preferences.compactMode]);

  // A.18.95: escala do texto base — index.css reage a html[data-font-scale].
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.fontScale = preferences.fontScale;
  }, [preferences.fontScale]);

  const resetPreferences = useCallback(() => {
    setPreferences(defaultPreferences);
    try { localStorage.removeItem('user-preferences'); } catch { /* noop */ }
  }, []);

  const value = useMemo(
    () => ({ preferences, updatePreference, resetPreferences }),
    [preferences, updatePreference, resetPreferences],
  );

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences() {
  const ctx = useContext(UserPreferencesContext);
  if (!ctx) throw new Error('useUserPreferences must be used within UserPreferencesProvider');
  return ctx;
}
