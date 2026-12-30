import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { highlightFocusTarget } from './focus-highlight';

function renderAlvo() {
  render(
    <div>
      <div data-focus-id="j1">OS 1</div>
    </div>,
  );
  return screen.getByText('OS 1');
}

describe('highlightFocusTarget (A.18.138)', () => {
  it('destaca o item identificado por data-focus-id', () => {
    const alvo = renderAlvo();

    const el = highlightFocusTarget('j1', { scroll: false });

    expect(el).toBe(alvo);
    expect(alvo.classList.contains('deeplink-focus-highlight')).toBe(true);
  });

  it('devolve o foco do teclado ao item', () => {
    const alvo = renderAlvo();

    highlightFocusTarget('j1', { scroll: false, focus: true });

    expect(document.activeElement).toBe(alvo);
  });

  it('nao faz nada quando o item sumiu da lista', () => {
    expect(highlightFocusTarget('nao-existe', { scroll: false })).toBeNull();
  });
});
