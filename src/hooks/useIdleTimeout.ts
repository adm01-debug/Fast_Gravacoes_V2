import { useCallback, useEffect, useRef, useState } from 'react';

const EVENTOS_ATIVIDADE = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'mousemove'] as const;

export interface UseIdleTimeoutOptions {
  /** Tempo sem interação até considerar inativo. Padrão: 3 minutos. */
  timeoutMs?: number;
  enabled?: boolean;
  onIdle?: () => void;
}

/**
 * A.18.134: detecta inatividade (quiosque). O estado é derivado de `enabled`,
 * então desligar o guard não deixa o overlay preso na tela.
 */
export function useIdleTimeout({
  timeoutMs = 3 * 60 * 1000,
  enabled = true,
  onIdle,
}: UseIdleTimeoutOptions = {}) {
  const [inativo, setInativo] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onIdleRef = useRef(onIdle);

  useEffect(() => {
    onIdleRef.current = onIdle;
  }, [onIdle]);

  const limparTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const armarTimer = useCallback(() => {
    limparTimer();
    if (!enabled) return;
    timerRef.current = setTimeout(() => {
      setInativo(true);
      onIdleRef.current?.();
    }, timeoutMs);
  }, [enabled, limparTimer, timeoutMs]);

  const retomar = useCallback(() => {
    setInativo(false);
    armarTimer();
  }, [armarTimer]);

  useEffect(() => {
    if (!enabled) {
      limparTimer();
      return;
    }
    const aoInteragir = () => {
      if (document.visibilityState === 'hidden') return;
      armarTimer();
    };
    armarTimer();
    for (const evento of EVENTOS_ATIVIDADE) {
      window.addEventListener(evento, aoInteragir, { passive: true });
    }
    document.addEventListener('visibilitychange', aoInteragir);
    return () => {
      limparTimer();
      for (const evento of EVENTOS_ATIVIDADE) {
        window.removeEventListener(evento, aoInteragir);
      }
      document.removeEventListener('visibilitychange', aoInteragir);
    };
  }, [enabled, armarTimer, limparTimer]);

  return { isIdle: enabled && inativo, retomar };
}
