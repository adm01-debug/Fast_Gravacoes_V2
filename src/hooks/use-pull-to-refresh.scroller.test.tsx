import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render } from '@testing-library/react';
import React from 'react';
import { usePullToRefresh } from './use-pull-to-refresh';

// O div do puxe-para-atualizar tem `overflow-y-auto`, mas sem altura propria
// ele cresce com o conteudo e nunca rola: o scrollTop dele e sempre 0. Quem
// rola e um ancestral (no app, o `main#main-content-scroll` do MainLayout).
// Enquanto o gate olhava o div do proprio hook, o arrasto para baixo no meio
// da lista disparava a atualizacao em qualquer posicao de rolagem.
function Harness({ onRefresh }: { onRefresh: () => void }) {
  const { ref } = usePullToRefresh<HTMLDivElement>({ onRefresh });
  return (
    <div data-testid="scroller" style={{ overflowY: 'auto' }}>
      <div ref={ref} data-testid="puller" style={{ overflowY: 'auto' }}>
        conteudo
      </div>
    </div>
  );
}

// jsdom nao calcula layout: as medidas de rolagem sao postas a mao.
function medir(el: HTMLElement, scrollHeight: number, clientHeight: number) {
  Object.defineProperty(el, 'scrollHeight', { value: scrollHeight, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: clientHeight, configurable: true });
}

function fireTouch(target: HTMLElement, type: string, clientY?: number) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  if (clientY !== undefined) {
    Object.defineProperty(event, 'touches', { value: [{ clientY }] });
  }
  act(() => {
    target.dispatchEvent(event);
  });
}

function pull(target: HTMLElement, from: number, to: number) {
  fireTouch(target, 'touchstart', from);
  fireTouch(target, 'touchmove', to);
  fireTouch(target, 'touchend');
}

describe('usePullToRefresh — o gate do gesto olha o elemento que de fato rola', () => {
  const onRefresh = vi.fn();

  beforeEach(() => {
    onRefresh.mockClear();
  });

  function montar(scrollTopDoScroller: number) {
    const { getByTestId } = render(<Harness onRefresh={onRefresh} />);
    const scroller = getByTestId('scroller');
    const puller = getByTestId('puller');
    // O ancestral rola; o div do hook cresce com o conteudo e nao rola.
    medir(scroller, 2000, 500);
    medir(puller, 2000, 2000);
    scroller.scrollTop = scrollTopDoScroller;
    return { scroller, puller };
  }

  it('nao dispara quando o scroller real esta rolado no meio da tela', async () => {
    const { puller, scroller } = montar(600);
    expect(scroller.scrollTop).toBe(600);
    expect(puller.scrollTop).toBe(0); // o div do hook mente: esta sempre no topo

    pull(puller, 10, 400);

    await new Promise((r) => setTimeout(r, 20));
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('dispara quando o scroller real esta no topo', async () => {
    const { puller } = montar(0);

    pull(puller, 10, 400);

    await new Promise((r) => setTimeout(r, 20));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('nao dispara quando a lista tocada dentro da pagina esta rolada', async () => {
    const { puller } = montar(0);
    const lista = document.createElement('div');
    lista.style.overflowY = 'auto';
    puller.appendChild(lista);
    medir(lista, 2000, 300);
    lista.scrollTop = 400;

    pull(lista, 10, 400);

    await new Promise((r) => setTimeout(r, 20));
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
