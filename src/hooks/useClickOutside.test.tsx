import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useClickOutside } from './useClickOutside';

// Recuperado de uma branch sem PR (claude/chore-lazy-pdf-imagem-261202-1402).
// Este teste existe para que a recuperacao nao vire codigo morto de novo: se a
// implementacao parar de fechar no clique de fora, a CI acusa.

function Painel({ aoFechar }: { aoFechar: () => void }) {
  const ref = useClickOutside<HTMLDivElement>(aoFechar);
  return (
    <div>
      <div ref={ref} data-testid="dentro">menu</div>
      <button type="button" data-testid="fora">fora</button>
    </div>
  );
}

describe('useClickOutside', () => {
  it('chama o handler quando o clique acontece fora do elemento', () => {
    const fechar = vi.fn();
    render(<Painel aoFechar={fechar} />);
    fireEvent.mouseDown(screen.getByTestId('fora'));
    expect(fechar).toHaveBeenCalledTimes(1);
  });

  it('nao chama o handler quando o clique e dentro do elemento', () => {
    const fechar = vi.fn();
    render(<Painel aoFechar={fechar} />);
    fireEvent.mouseDown(screen.getByTestId('dentro'));
    expect(fechar).not.toHaveBeenCalled();
  });

  it('remove o listener ao desmontar', () => {
    const fechar = vi.fn();
    const { unmount } = render(<Painel aoFechar={fechar} />);
    unmount();
    fireEvent.mouseDown(document.body);
    expect(fechar).not.toHaveBeenCalled();
  });
});
