/* eslint-disable jsx-a11y/aria-role -- role aqui e a prop do ChatMessage, nao ARIA */
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
const { useUpdateJob } = vi.hoisted(() => ({ useUpdateJob: vi.fn(() => ({ mutateAsync: vi.fn() })) }));
vi.mock('@/features/jobs/hooks/useJobs', () => ({ useUpdateJob }));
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
import type { FichaComLimites } from './parameterLimits';

const ficha: FichaComLimites = {
  id: 'f1',
  titulo: 'Serigrafia em caneca',
  tecnica: 'Serigrafia',
  faixas: { speed: { min: 200, max: 500 }, temperature: { min: 150, max: 180 } },
};

const textoDoAlerta = () =>
  screen.getByText(/Valor acima da refer/i).closest('div')?.parentElement?.textContent ?? '';

describe('ChatMessage ? limite real da ficha tecnica (A.11.44)', () => {
  it('alerta com a faixa da ficha mesmo quando o texto cita limite maior', () => {
    render(
      <ChatMessage
        role="assistant"
        content={'Ficha Serigrafia em caneca\nVelocidade: 800 mm/s\nO limite do equipamento e 900 mm/s.'}
        fichas={[ficha]}
      />,
    );
    const texto = textoDoAlerta();
    expect(texto).toContain('800');
    expect(texto).toContain('200 a 500 mm/s');
  });

  it('nao alerta quando o valor esta dentro da faixa da ficha, apesar do limite citado', () => {
    render(
      <ChatMessage
        role="assistant"
        content={'Ficha Serigrafia em caneca\nVelocidade: 300 mm/s\nO limite do equipamento e 100 mm/s.'}
        fichas={[ficha]}
      />,
    );
    expect(screen.queryByText(/Valor acima da refer/i)).toBeNull();
  });

  it('sem ficha citada, mantem a comparacao com o limite do texto', () => {
    render(
      <ChatMessage
        role="assistant"
        content={'Sugestao:\nVelocidade: 800 mm/s\nO limite do equipamento e 500 mm/s.'}
        fichas={[ficha]}
      />,
    );
    // A referencia do texto usa espaco fixo entre valor e unidade.
    expect(textoDoAlerta().replace(/\u00a0/g, ' ')).toContain('500 mm/s');
  });
});
