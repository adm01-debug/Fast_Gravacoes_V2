import { describe, it, expect } from 'vitest';
import { aoFecharDevolverFoco } from '@/components/ui/dialog';

// A.18.98: fechar um modal empilhado não pode jogar o foco no gatilho do
// modal que continua aberto.

function montarDialogos(estados: Array<'open' | 'closed'>) {
  document.body.innerHTML = estados
    .map((estado, i) => `<div role="dialog" data-state="${estado}" tabindex="-1" id="d${i}">modal ${i}</div>`)
    .join('');
}

describe('aoFecharDevolverFoco (modais empilhados)', () => {
  it('segura o foco no modal que continua aberto', () => {
    montarDialogos(['open', 'open']);
    const evento = new Event('focusScope.autoFocusOnUnmount', { cancelable: true });
    aoFecharDevolverFoco(evento);

    expect(evento.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('d1');
  });

  it('não interfere quando é o único modal aberto', () => {
    montarDialogos(['open']);
    const evento = new Event('focusScope.autoFocusOnUnmount', { cancelable: true });
    aoFecharDevolverFoco(evento);

    // Sem outro modal, o Radix devolve o foco ao gatilho normalmente.
    expect(evento.defaultPrevented).toBe(false);
  });

  it('ignora modais já fechados', () => {
    montarDialogos(['closed']);
    const evento = new Event('focusScope.autoFocusOnUnmount', { cancelable: true });
    aoFecharDevolverFoco(evento);

    expect(evento.defaultPrevented).toBe(false);
  });
});