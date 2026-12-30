/* eslint-disable jsx-a11y/aria-role -- role aqui e a prop do ChatMessage, nao ARIA */
import { render, screen } from '@testing-library/react';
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

const JOBS = [{ id: 'job-1', order_number: '1234', notes: null }];

describe('ChatMessage — mencoes viram deep links (A.11.5)', () => {
  it('linka a OS citada para o detalhe e destaca o parametro com unidade', () => {
    render(
      <MemoryRouter>
        <ChatMessage
          role="assistant"
          content={'A OS 1234 pede ajuste.\nVelocidade: 800 mm/s'}
          jobs={JOBS}
        />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: /OS 1234/i });
    expect(link.getAttribute('href')).toBe('/kanban?modal=job&id=job-1');
    expect(screen.getAllByText(/800 mm\/s/).length).toBeGreaterThan(0);
  });

  it('nao cria link quando a OS citada nao esta entre as abertas', () => {
    render(
      <MemoryRouter>
        <ChatMessage role="assistant" content="A OS 9999 nao esta na fila." jobs={JOBS} />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: /OS 9999/i })).toBeNull();
  });

  it('linka a maquina citada na resposta para a tela de maquinas', () => {
    render(
      <MemoryRouter>
        <ChatMessage
          role="assistant"
          content="A Tampografica 02 esta com contrapressao alta."
          jobs={JOBS}
          machines={[{ id: 'mach-1', name: 'Tampografica 02', code: 'TG-02' }]}
        />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: /Tampografica 02/i });
    expect(link.getAttribute('href')).toBe('/machines?maquina=Tampografica%2002');
  });
});
