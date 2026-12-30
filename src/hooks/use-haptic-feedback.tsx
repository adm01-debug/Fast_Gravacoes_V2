import * as React from 'react';
import {
  HAPTIC_PREFERENCE_EVENT,
  isHapticEnabled,
  saveHapticEnabled,
} from '@/lib/hapticFeedback';

export type HapticPattern =
  'light' | 'medium' | 'heavy' | 'selection' | 'success' | 'warning' | 'error';

interface HapticOptions {
  enabled?: boolean;
}

interface HapticFeedback {
  trigger: (pattern?: HapticPattern) => void;
  isSupported: boolean;
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

// Vibration patterns in milliseconds
const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  light: 10,
  medium: 25,
  heavy: 50,
  selection: 5,
  success: [10, 50, 10],
  warning: [30, 50, 30],
  error: [50, 100, 50, 100, 50],
};

export function useHapticFeedback(options: HapticOptions = {}): HapticFeedback {
  // A.18.111: a vibração respeita a preferência do usuário gravada em
  // `user-preferences` (o mesmo opt-out do som). `options.enabled` continua
  // vencendo quando o chamador quer desligar só naquele ponto.
  const { enabled: overrideEnabled } = options;
  const [preferenciaLigada, setPreferenciaLigada] = React.useState(() =>
    isHapticEnabled()
  );

  React.useEffect(() => {
    if (overrideEnabled !== undefined) return;
    const sincronizar = () => setPreferenciaLigada(isHapticEnabled());
    window.addEventListener(HAPTIC_PREFERENCE_EVENT, sincronizar);
    window.addEventListener('storage', sincronizar);
    return () => {
      window.removeEventListener(HAPTIC_PREFERENCE_EVENT, sincronizar);
      window.removeEventListener('storage', sincronizar);
    };
  }, [overrideEnabled]);

  const enabled = overrideEnabled ?? preferenciaLigada;

  const isSupported = React.useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'vibrate' in navigator;
  }, []);

  const setEnabled = React.useCallback((next: boolean) => {
    setPreferenciaLigada(next);
    saveHapticEnabled(next);
  }, []);

  const trigger = React.useCallback(
    (pattern: HapticPattern = 'light') => {
      if (!enabled || !isSupported) return;

      try {
        const vibrationPattern = HAPTIC_PATTERNS[pattern];
        navigator.vibrate(vibrationPattern);
      } catch (error) {
        // Silently fail if vibration is not allowed
        // Haptic feedback not available - silent fail in production
      }
    },
    [enabled, isSupported]
  );

  return {
    trigger,
    isSupported,
    enabled,
    setEnabled,
  };
}

// Etapa 199: useHapticButton e useHapticInteraction sairam. Nenhum consumidor,
// e o padrao integrado e outro: dez arquivos importam useHapticFeedback e
// chamam trigger() no proprio handler (ex.: NavButton.tsx:27, JobBlock.tsx:22,
// MobileNavigation.tsx:199, OEEDashboard.tsx:184).
