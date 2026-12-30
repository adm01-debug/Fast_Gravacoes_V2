import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Breadcrumbs } from './Breadcrumbs';
import { SoundFeedback } from '@/lib/soundFeedback';

vi.mock('@/hooks/use-haptic-feedback', () => ({
  useHapticFeedback: () => ({ trigger: vi.fn() }),
}));
vi.mock('@/lib/soundFeedback', () => ({
  SoundFeedback: { navForward: vi.fn(), navBack: vi.fn() },
}));

const voltar = vi.fn();
vi.mock('@/hooks/use-back-navigation', () => ({
  useBackNavigation: () => ({ voltar, canGoBack: true, destino: '/' }),
}));

function renderizar(rota = '/clientes/42') {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Breadcrumbs />
    </MemoryRouter>
  );
}

describe('Breadcrumbs — feedback do Voltar (A.18.73)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('o botão Voltar toca o som de retorno, nao o de ida', () => {
    renderizar();
    fireEvent.click(screen.getByLabelText('Voltar para a tela anterior'));
    expect(SoundFeedback.navBack).toHaveBeenCalled();
    expect(SoundFeedback.navForward).not.toHaveBeenCalled();
    expect(voltar).toHaveBeenCalled();
  });

  it('o Voltar devolve o feedback no pointerdown, antes da troca de tela', () => {
    renderizar();
    fireEvent.pointerDown(screen.getByLabelText('Voltar para a tela anterior'));
    expect(SoundFeedback.navBack).toHaveBeenCalledTimes(1);
  });
});
