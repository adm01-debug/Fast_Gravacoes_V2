import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SwipeIndicator } from './SwipeIndicator';

function montar(rota: string, props: { swiping?: boolean; direction?: 'left' | 'right' | null; distance?: number; destinationLabel?: string } = {}) {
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
    montar('/jobs', { swiping: true, direction: 'right', distance: 100 });
    const indicador = screen.getByTestId('swipe-indicator');
    const alvo = indicador.firstElementChild as HTMLElement;
    await waitFor(() => {
      expect(Number(alvo.style.opacity || '0')).toBeGreaterThan(0);
    });
  });

  it('mostra o nome da tela de destino do Voltar', () => {
    montar('/jobs', { swiping: true, direction: 'right', distance: 100, destinationLabel: 'Kanban' });
    expect(screen.getByText('Kanban')).toBeTruthy();
  });

  it('sem destino informado mostra Voltar', () => {
    montar('/jobs', { swiping: true, direction: 'right', distance: 100 });
    expect(screen.getByText('Voltar')).toBeTruthy();
  });

  it('apaga quando o gesto termina', async () => {
    const { rerender } = montar('/jobs', { swiping: true, direction: 'right', distance: 100 });
    const alvo = screen.getByTestId('swipe-indicator').firstElementChild as HTMLElement;
    await waitFor(() => expect(Number(alvo.style.opacity || '0')).toBeGreaterThan(0));
    rerender(
      <MemoryRouter initialEntries={['/jobs']}>
        <SwipeIndicator swiping={false} direction={null} distance={0} />
      </MemoryRouter>
    );
    await waitFor(() => expect(Number(alvo.style.opacity || '0')).toBe(0), { timeout: 2000 });
  });
});