import type { KeyboardEvent } from 'react';

/**
 * A.18.69 — cartão clicável que também abre por teclado.
 *
 * Um `<div onClick>` só funciona com mouse: quem está no chão de fábrica com
 * teclado (ou leitor de tela) não consegue abrir o cartão. Devolvemos as props
 * que fazem o cartão se comportar como botão sem virar `<button>` (o conteúdo
 * interno tem botões próprios, e `<button>` dentro de `<button>` é HTML
 * inválido). Espaço é interceptado porque, num elemento focável, ele rola a
 * página em vez de ativar.
 */
export function tecladoDeAcao(ativar: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    'aria-haspopup': 'dialog' as const,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      ativar();
    },
  };
}
