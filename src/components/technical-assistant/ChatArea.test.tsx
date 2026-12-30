import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ChatArea } from './ChatArea';
import type { TechnicalMessage } from '@/hooks/useTechnicalConversations';

vi.mock('./FileAnalyzer', () => ({ FileAnalyzer: () => <div /> }));
vi.mock('./ChatMessage', () => ({
  ChatMessage: ({ content }: { content: string }) => <div>{content}</div>,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// O teste cobre a barra de acoes; a lista de OS abertas vem do banco e nao faz
// parte do que ele verifica.
vi.mock('@/features/jobs/hooks/useJobs', () => ({ useJobs: () => ({ data: [] }) }));

const MENSAGENS: TechnicalMessage[] = [
  { id: 'm1', conversation_id: 'c1', role: 'user', content: 'Qual a potência para aço?', created_at: '2026-01-01T00:00:00Z' },
  { id: 'm2', conversation_id: 'c1', role: 'assistant', content: 'Comece com 70% e ajuste.', created_at: '2026-01-01T00:01:00Z' },
];

const props = {
  selectedConversationId: 'c1',
  messages: MENSAGENS,
  isStreaming: false,
  isLoadingMessages: false,
  input: '',
  onInputChange: vi.fn(),
  onSend: vi.fn(),
  onNewConversation: vi.fn(),
  isCreating: false,
  suggestions: [],
};

const renderChat = (over: Partial<typeof props> = {}) =>
  render(
    <MemoryRouter>
      <ChatArea {...props} {...over} />
    </MemoryRouter>,
  );

// Etapa 084: a barra do chat tinha três botões sem nenhuma ação — microfone
// ("Entrada por Voz"), "Copiar Tudo" e "Gerar PDF Técnico". Os dois últimos
// prometiam função que o sistema não tem; o de copiar tinha destino real.
describe('ChatArea — barra de ações (etapa 084)', () => {
  const escrever = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    escrever.mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: escrever } });
  });

  it('"Copiar Tudo" copia a conversa inteira, com quem falou cada parte', async () => {
    renderChat();

    fireEvent.click(screen.getByRole('button', { name: /copiar tudo/i }));

    await waitFor(() => expect(escrever).toHaveBeenCalledTimes(1));
    expect(escrever.mock.calls[0][0]).toBe(
      'Você: Qual a potência para aço?\n\nAssistente: Comece com 70% e ajuste.',
    );
  });

  it('sem mensagens, o botão de copiar fica desabilitado', () => {
    renderChat({ messages: [], selectedConversationId: 'c1' });

    const botao = screen.queryByRole('button', { name: /copiar tudo/i });
    if (botao) expect(botao).toBeDisabled();
  });

  it('os botões que não faziam nada saíram da tela', () => {
    renderChat();

    expect(screen.queryByRole('button', { name: /gerar pdf/i })).toBeNull();
    expect(screen.queryByTitle(/entrada por voz/i)).toBeNull();
  });
});
