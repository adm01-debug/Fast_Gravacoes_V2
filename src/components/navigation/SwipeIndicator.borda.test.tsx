import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { SwipeIndicator } from './SwipeIndicator';

function Harness({ fromEdge = true }: { fromEdge?: boolean }) {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => navigate('/jobs')}>ir</button>
      <SwipeIndicator swiping direction="right" distance={100} fromEdge={fromEdge} destinoFallback="/kanban" />
    </>
  );
}

describe('SwipeIndicator — borda e destino (A.18.61)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('nao acende quando o arrasto nao nasceu na borda', async () => {
    render(
      <MemoryRouter initialEntries={['/jobs']}>
        <SwipeIndicator swiping direction="right" distance={100} fromEdge={false} />
      </MemoryRouter>
    );
    const alvo = screen.getByTestId('swipe-indicator').firstElementChild as HTMLElement;
    await new Promise((r) => setTimeout(r, 80));
    expect(Number(alvo.style.opacity || '0')).toBe(0);
  });

  it('nomeia a tela anterior quando o gesto nasce na borda', async () => {
    render(
      <MemoryRouter initialEntries={['/kanban']}>
        <Harness />
      </MemoryRouter>
    );
    act(() => {
      fireEvent.click(screen.getByText('ir'));
    });
    await waitFor(() => expect(screen.getByTestId('swipe-indicator-destino').textContent).toBe('Kanban'));
  });

  it('cai no pai logico quando nao ha tela anterior registrada', async () => {
    render(
      <MemoryRouter initialEntries={['/jobs']}>
        <SwipeIndicator swiping direction="right" distance={100} fromEdge destinoFallback="/kanban" />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('swipe-indicator-destino').textContent).toBe('Kanban'));
  });

  it('nao deixa timer pendente acender o indicador depois do desmonte', async () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <MemoryRouter initialEntries={['/jobs']}>
        <SwipeIndicator swiping={false} direction="right" distance={0} fromEdge />
      </MemoryRouter>
    );
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
