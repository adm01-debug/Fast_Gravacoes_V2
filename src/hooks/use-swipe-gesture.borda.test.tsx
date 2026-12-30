import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useSwipeGesture } from './use-swipe-gesture';

function Alvo() {
  const { ref, fromEdge, direction } = useSwipeGesture({ edgeWidth: 32 });
  return (
    <div data-testid="alvo" ref={ref as React.RefObject<HTMLDivElement>}>
      {`${fromEdge}|${direction ?? ''}`}
    </div>
  );
}

/** Dispara um TouchEvent com os pontos reais (jsdom nao constroi Touch). */
function despertarTouch(el: HTMLElement, tipo: 'touchstart' | 'touchmove' | 'touchend', x = 0, y = 0) {
  const ev = new Event(tipo, { bubbles: true, cancelable: true });
  const pontos = [{ clientX: x, clientY: y }];
  Object.defineProperty(ev, 'touches', { value: tipo === 'touchend' ? [] : pontos });
  Object.defineProperty(ev, 'changedTouches', { value: pontos });
  act(() => {
    el.dispatchEvent(ev);
  });
}

describe('useSwipeGesture — sinal fromEdge (A.18.61)', () => {
  it('marca fromEdge quando o toque nasce na borda de 32px', () => {
    render(<Alvo />);
    const el = screen.getByTestId('alvo');
    despertarTouch(el, 'touchstart', 10, 200);
    expect(el.textContent).toBe('true|');
    despertarTouch(el, 'touchend');
    expect(el.textContent).toBe('false|');
  });

  it('nao marca fromEdge quando o toque nasce no meio da tela', () => {
    render(<Alvo />);
    const el = screen.getByTestId('alvo');
    despertarTouch(el, 'touchstart', 120, 200);
    // A.18.61: com borda configurada o gesto que nasce fora da borda e descartado
    // no touchstart, entao nem o arrasto para a direita pode ligar o indicador.
    expect(el.textContent).toBe('false|');
    despertarTouch(el, 'touchmove', 260, 205);
    expect(el.textContent).toBe('false|');
  });

  it('nao liga fromEdge com borda zero mesmo que o arrasto venha do meio', () => {
    function AlvoSemBorda() {
      const { ref, fromEdge, direction } = useSwipeGesture({ edgeWidth: 0 });
      return (
        <div data-testid="alvo-sem-borda" ref={ref as React.RefObject<HTMLDivElement>}>
          {`${fromEdge}|${direction ?? ''}`}
        </div>
      );
    }
    render(<AlvoSemBorda />);
    const el = screen.getByTestId('alvo-sem-borda');
    despertarTouch(el, 'touchstart', 120, 200);
    // sem borda configurada fromEdge e sempre true (comportamento antigo preservado)
    expect(el.textContent).toBe('true|');
    despertarTouch(el, 'touchmove', 220, 205);
    expect(el.textContent).toMatch(/right$/);
  });
});
