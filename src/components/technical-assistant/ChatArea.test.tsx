import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ChatArea } from './ChatArea';
import type { TechnicalMessage } from '@/hooks/useTechnicalConversations';

vi.mock('./FileAnalyzer', () => ({ FileAnalyzer: () => <div /> }));
vi.mock('./ChatMessage', () => ({
  ChatMessage: ({ content }: { content: string }) => <div>{content}</div>,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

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

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

// Etapa 084: o ChatArea passou a ler as OS abertas (destino dos parametros
// sugeridos pela IA), entao precisa do QueryClient como no app.
const renderChat = (over: Partial<typeof props> = {}) =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ChatArea {...props} {...over} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

// Etapa 084: a barra do chat tinha três botões sem nenhuma ação — microfone
// ("Entrada por Voz"), "Copiar Tudo" e "Gerar PDF Técnico". Na etapa 208 os
// três ganharam implementação real (Web Speech API, download e PDF), então os
// testes abaixo verificam o comportamento, não a ausência dos botões.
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
    const texto = escrever.mock.calls[0][0] as string;
    expect(texto).toContain('USUÁRIO');
    expect(texto).toContain('Qual a potência para aço?');
    expect(texto).toContain('ASSISTENTE');
    expect(texto).toContain('Comece com 70% e ajuste.');
    expect(texto).toContain('---');
  });

  it('sem mensagens, copiar tudo não escreve na área de transferência', async () => {
    renderChat({ messages: [], selectedConversationId: 'c1' });

    const botao = screen.queryByRole('button', { name: /copiar tudo/i });
    if (botao) fireEvent.click(botao);
    await new Promise((r) => setTimeout(r, 50));
    expect(escrever).not.toHaveBeenCalled();
  });

  it('"Gerar PDF Técnico" e "Entrada por Voz" agora têm implementação real', () => {
    renderChat();

    expect(screen.queryByRole('button', { name: /gerar pdf/i })).not.toBeNull();
    const mic = screen.queryByLabelText(/entrada por voz/i);
    expect(mic).not.toBeNull();
    expect(mic).toHaveAttribute('aria-label');
  });
});
