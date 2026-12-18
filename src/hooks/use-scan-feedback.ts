import { useCallback } from 'react';
import { useHapticFeedback } from '@/hooks/use-haptic-feedback';
import { useFeedback } from '@/components/feedback/FeedbackProvider';

/**
 * Retorno de um scan para quem esta de pe, com o celular na mao e sem olhar a
 * tela: vibracao diferente por resultado + toast do FeedbackProvider.
 *
 * A.8.28/A.8.58: o `FeedbackProvider` estava montado desde o inicio e nenhuma
 * tela usava; e o `useHapticFeedback` tinha 10 chamadores soltos, cada um
 * escolhendo o proprio padrao. Aqui os dois passam a ter um consumidor real e
 * um padrao unico: sucesso vibra curto, falha vibra longo, leitura em curso
 * quase nao vibra.
 *
 * Em ambiente sem `navigator.vibrate` (desktop) so o toast aparece.
 */
export function useScanFeedback() {
  const haptic = useHapticFeedback();
  const feedback = useFeedback();

  const scanAccepted = useCallback((title: string, message?: string) => {
    haptic.trigger('success');
    feedback.showSuccess(title, message);
  }, [haptic, feedback]);

  const scanRejected = useCallback((title: string, message?: string) => {
    haptic.trigger('error');
    feedback.showError(title, message);
  }, [haptic, feedback]);

  const scanDetected = useCallback(() => {
    haptic.trigger('selection');
  }, [haptic]);

  return { scanAccepted, scanRejected, scanDetected, isSupported: haptic.isSupported };
}
