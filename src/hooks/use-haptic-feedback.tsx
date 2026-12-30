import * as React from "react";

export type HapticPattern = 'light' | 'medium' | 'heavy' | 'selection' | 'success' | 'warning' | 'error';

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
  const { enabled: initialEnabled = true } = options;
  const [enabled, setEnabled] = React.useState(initialEnabled);

  const isSupported = React.useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'vibrate' in navigator;
  }, []);

  const trigger = React.useCallback((pattern: HapticPattern = 'light') => {
    if (!enabled || !isSupported) return;

    try {
      const vibrationPattern = HAPTIC_PATTERNS[pattern];
      navigator.vibrate(vibrationPattern);
    } catch (error) {
      // Silently fail if vibration is not allowed
      // Haptic feedback not available - silent fail in production
    }
  }, [enabled, isSupported]);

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
