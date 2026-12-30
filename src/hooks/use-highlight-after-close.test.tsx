import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useHighlightAfterClose } from './use-highlight-after-close';

function Lista() {
  const [aberto, setAberto] = useState(false);
  useHighlightAfterClose(aberto, 'j1');
  return (
    <div>
      <button type="button" onClick={() => setAberto((v) => !v)}>
        fechar
      </button>
      <div data-focus-id="j1">OS 1</div>
    </div>
  );
}

describe('useHighlightAfterClose (A.18.138)', () => {
  it('destaca e foca a linha quando o detalhe fecha', async () => {
    render(<Lista />);
    const alvo = screen.getByText('OS 1');

    act(() => {
      screen.getByRole('button', { name: 'fechar' }).click();
    });
    act(() => {
      screen.getByRole('button', { name: 'fechar' }).click();
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });

    expect(alvo.classList.contains('deeplink-focus-highlight')).toBe(true);
    expect(document.activeElement).toBe(alvo);
  });
});
