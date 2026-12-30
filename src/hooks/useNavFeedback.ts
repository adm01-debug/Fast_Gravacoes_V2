import { useCallback } from 'react';
import { useHapticFeedback } from '@/hooks/use-haptic-feedback';
import { SoundFeedback } from '@/lib/soundFeedback';

/**
 * A.18.73: todo controle que troca de tela devolve algo em menos de 100ms.
 * O toque vibra (onde houver motor haptico) e o som do sentido da navegacao
 * toca no `pointerdown` — antes de o navegador montar a proxima rota.
 */
export function useNavFeedback() {
  const { trigger } = useHapticFeedback();

  const avancar = useCallback(() => {
    trigger('light');
    SoundFeedback.navForward();
  }, [trigger]);

  const voltar = useCallback(() => {
    trigger('light');
    SoundFeedback.navBack();
  }, [trigger]);

  return { avancar, voltar };
}
