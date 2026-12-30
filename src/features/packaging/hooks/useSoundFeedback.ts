import { playTone } from '@/lib/soundFeedback';

type SoundType = 'success' | 'error' | 'warning' | 'scan';

/**
 * Sons da embalagem. A.8.68: antes este hook tinha o proprio AudioContext e
 * proprio mapa de tons, sem respeitar o `soundEnabled` de toda a navegacao —
 * o mesmo usuario recebia som aqui e silencio no resto do sistema. Agora os
 * tons vivem em `@/lib/soundFeedback` e o opt-out e um so.
 */
export function useSoundFeedback() {
  const playSound = (type: SoundType) => {
    switch (type) {
      case 'success':
        playTone(880, 0.3, 'sine', 0.1);
        break;
      case 'error':
        playTone(220, 0.4, 'square', 0.2);
        break;
      case 'scan':
        playTone(1200, 0.05, 'sine', 0.05);
        break;
      case 'warning':
        playTone(440, 0.1, 'triangle', 0.1);
        setTimeout(() => playTone(440, 0.1, 'triangle', 0.1), 150);
        break;
    }
  };

  return { playSound };
}
