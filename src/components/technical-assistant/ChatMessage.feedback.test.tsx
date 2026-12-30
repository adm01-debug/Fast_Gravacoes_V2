/* eslint-disable jsx-a11y/aria-role -- role aqui e a prop do ChatMessage, nao ARIA */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/features/jobs/hooks/useJobs', () => ({
  useUpdateJob: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('./TechnicalArtifacts', () => ({
  MermaidDiagram: () => null,
  ParameterTable: () => null,
}));
vi.mock('@/components/voice/VoiceCommands', () => ({
  VoiceFeedbackButton: () => null,
}));
vi.mock('framer-motion', () => ({
  motion: new Proxy({}, { get: () => (p: Record<string, unknown>) => p.children }),
  useReducedMotion: () => false,
  AnimatePresence: (p: Record<string, unknown>) => p.children,
}));

import { ChatMessage } from './ChatMessage';

const renderMensagem = (props: Partial<React.ComponentProps<typeof ChatMessage>> = {}) =>
  render(
    <MemoryRouter>
      <ChatMessage role="assistant" content="Grave a 70% e ajuste o passo." {...props} />
    </MemoryRouter>,
  );

// A.11.18: os botoes de 👍/👎 mudavam de cor e nada era gravado.
describe('ChatMessage - avaliacao da resposta (A.11.18)', () => {
  it('entrega o voto ao chamador para ser gravado', () => {
    const onAvaliar = vi.fn();
    renderMensagem({ onAvaliar });

    fireEvent.click(screen.getByRole('button', { name: 'Marcar resposta como util' }));
    expect(onAvaliar).toHaveBeenCalledWith('up');

    fireEvent.click(screen.getByRole('button', { name: 'Marcar resposta como incorreta' }));
    expect(onAvaliar).toHaveBeenLastCalledWith('down');
  });

  it('mostra o voto ja gravado ao reabrir a conversa', () => {
    renderMensagem({ rating: 'down' });

    expect(
      screen.getByRole('button', { name: 'Marcar resposta como incorreta' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      screen.getByRole('button', { name: 'Marcar resposta como util' }).getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it('sem destino de gravacao o voto ainda aparece na tela', () => {
    renderMensagem();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar resposta como util' }));
    expect(
      screen.getByRole('button', { name: 'Marcar resposta como util' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });
});
