import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SwipeIndicator } from './SwipeIndicator';

type Props = {
  swiping?: boolean;
  direction?: 'left' | 'right' | null;
  distance?: number;
  origemNaBorda?: boolean;
  destino?: string;
};

function montar(rota: string, props: Props = {}) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <SwipeIndicator {...props} />
    </MemoryRouter>
  );
}

describe('SwipeIndicator', () => {
  it('nao aparece na raiz', () => {
    montar('/');
    expect(screen.queryByTestId('swipe-indicator')).toBeNull();
  });

  it('acende enquanto o dedo arrasta da borda para a direita', async () => {
    montar('/jobs', { swiping: true, direction: 'right', distance: 100, origemNaBorda: true });
    const indicador = screen.getByTestId('swipe-indicator');
    const alvo = indicador.firstElementChild as HTMLElement;
    await waitFor(() => {
      expect(Number(alvo.style.opacity || '0')).toBeGreaterThan(0);
    });
  });

  it('apaga quando o gesto termina', async () => {
    const { rerender } = montar('/jobs', { swiping: true, direction: 'right', distance: 100, origemNaBorda: true });
    const alvo = screen.getByTestId('swipe-indicator').firstElementChild as HTMLElement;
    await waitFor(() => expect(Number(alvo.style.opacity || '0')).toBeGreaterThan(0));
    rerender(
      <MemoryRouter initialEntries={['/jobs']}>
        <SwipeIndicator swiping={false} direction={null} distance={0} origemNaBorda={false} />
      </MemoryRouter>
    );
    await waitFor(() => expect(Number(alvo.style.opacity || '0')).toBe(0), { timeout: 2000 });
  });

  it('A.18.61: arrasto que comecou no meio da tela nao acende o indicador', async () => {
    montar('/jobs', { swiping: true, direction: 'right', distance: 160, origemNaBorda: false });
    const alvo = screen.getByTestId('swipe-indicator').firstElementChild as HTMLElement;
    await waitFor(() => expect(Number(alvo.style.opacity || '0')).toBe(0));
    expect(screen.queryByTestId('swipe-destino')).toBeNull();
  });

  it('A.18.61: mostra o nome da tela de destino do gesto', async () => {
    montar('/pending', { swiping: true, direction: 'right', distance: 100, origemNaBorda: true, destino: '/kanban' });
    expect(await screen.findByTestId('swipe-destino')).toHaveTextContent('Voltar para Kanban');
  });

  it('A.18.61: sem destino conhecido o rotulo cai em "Início"', async () => {
    montar('/jobs', { swiping: true, direction: 'right', distance: 100, origemNaBorda: true, destino: '/' });
    expect(await screen.findByTestId('swipe-destino')).toHaveTextContent('Voltar para Início');
  });
});