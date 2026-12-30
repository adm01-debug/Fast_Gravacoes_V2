import { useEffect, useRef } from 'react';
import { highlightFocusTarget } from '@/lib/focus-highlight';

/**
 * A.18.138: quando o detalhe fecha, o item de origem volta a receber foco e
 * ganha o destaque de deep-link. Antes o modal fechava sem indicar em qual
 * linha da lista a pessoa estava.
 */
export function useHighlightAfterClose(isOpen: boolean, focusId: string | null | undefined) {
  const estavaAberto = useRef(isOpen);

  useEffect(() => {
    const fechou = estavaAberto.current && !isOpen;
    estavaAberto.current = isOpen;
    if (!fechou || !focusId) return;

    // Espera o Dialog devolver o foco antes de mover para o item.
    const timer = window.setTimeout(() => {
      highlightFocusTarget(focusId, { focus: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, focusId]);
}
