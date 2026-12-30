/* eslint-disable jsx-a11y/aria-role -- role aqui e a prop do ChatMessage, nao ARIA */
import { render, screen } from '@testing-library/react';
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
  // Button usa useReducedMotion via micro-interactions; sem ele o render quebra.
  useReducedMotion: () => false,
  AnimatePresence: (p: Record<string, unknown>) => p.children,
}));

import { ChatMessage } from './ChatMessage';

describe('ChatMessage — alerta de valor acima da referencia', () => {
  it('nao alerta apenas porque o texto cita 800 mm/s', () => {
    render(<ChatMessage role="assistant" content="A velocidade ideal e 800 mm/s nesta fibra." />);
    expect(screen.queryByText(/acima da refer/i)).toBeNull();
    expect(screen.queryByText(/Bypass/i)).toBeNull();
  });

  it('alerta quando o texto traz valor acima da referencia citada', () => {
    render(
      <ChatMessage
        role="assistant"
        content={'Sugestao:\nVelocidade: 800 mm/s\nO limite do equipamento e 500 mm/s.'}
      />,
    );
    // A frase fica partida em varios <span>, entao o matcher olha o conteudo do container.
    const texto = screen.getByText(/Valor acima da refer/i).closest('div')?.parentElement?.textContent ?? '';
    expect(texto).toContain('800');
    expect(texto).toContain('500');
    expect(screen.getAllByText(/500 mm\/s/).length).toBeGreaterThan(0);
  });

  it('nao alerta quando o valor esta dentro da referencia', () => {
    render(
      <ChatMessage
        role="assistant"
        content={'Sugestao:\nVelocidade: 300 mm/s\nO limite do equipamento e 500 mm/s.'}
      />,
    );
    expect(screen.queryByText(/acima da refer/i)).toBeNull();
  });

  it('nao compara grandezas de unidades diferentes (12 s contra limite de 8 bar)', () => {
    render(
      <ChatMessage
        role="assistant"
        content={'Ajuste:\nTempo de ciclo: 12 s\nPressao: 6 bar\nO limite de pressao e 8 bar.'}
      />,
    );
    expect(screen.queryByText(/acima da refer/i)).toBeNull();
  });
});
