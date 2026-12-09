export const FOCUS_HIGHLIGHT_CLASS = 'deeplink-focus-highlight';

export interface HighlightOptions {
  /** Move o foco do teclado para o item (retorno do modal). */
  focus?: boolean;
  /** Rola a lista ate o item. Padrao: true. */
  scroll?: boolean;
  /** Duracao do destaque em ms. */
  durationMs?: number;
}

/**
 * A.18.138: destaca e/ou foca o item identificado por `data-focus-id`.
 * Extraido do useDeepLinkFocus para que o fechamento de modal use o mesmo
 * realce visual do deep-link, em vez de inventar outro.
 */
export function highlightFocusTarget(id: string, options: HighlightOptions = {}): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`[data-focus-id="${CSS.escape(id)}"]`);
  if (!el) return null;

  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (options.scroll !== false && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  }

  el.classList.add(FOCUS_HIGHLIGHT_CLASS);
  const duration = options.durationMs ?? 2400;
  window.setTimeout(() => el.classList.remove(FOCUS_HIGHLIGHT_CLASS), duration);

  if (options.focus) {
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  }

  return el;
}
