import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ChatArea } from './ChatArea';
import type { TechnicalMessage } from '@/hooks/useTechnicalConversations';

const { salvarPdf, autoTable } = vi.hoisted(() => ({
  salvarPdf: vi.fn(),
  autoTable: vi.fn(),
}));

vi.mock('./FileAnalyzer', () => ({ FileAnalyzer: () => <div /> }));
vi.mock('./ChatMessage', () => ({
  ChatMessage: ({ content }: { content: string }) => <div>{content}</div>,
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('jspdf', () => ({
  default: class {
    setFontSize = vi.fn();
    text = vi.fn();
    save = salvarPdf;
  },
}));
vi.mock('jspdf-autotable', () => ({ default: autoTable }));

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

class ReconhecimentoFalso {
  static ultimo: ReconhecimentoFalso | null = null;
  lang = '';
  interimResults = false;
  continuous = false;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  constructor() {
    ReconhecimentoFalso.ultimo = this;
  }
}

function semWebSpeech() {
  delete (window as unknown as Record<string, unknown>).SpeechRecognition;
  delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
}

describe('ChatArea — barra de ações (etapa 084)', () => {
  const escrever = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    semWebSpeech();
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

  it('"Gerar PDF Técnico" gera o arquivo com a conversa', async () => {
    renderChat();

    fireEvent.click(screen.getByRole('button', { name: /gerar pdf/i }));

    await waitFor(() => expect(salvarPdf).toHaveBeenCalledTimes(1));
    expect(String(salvarPdf.mock.calls[0][0])).toMatch(/^diagnostico-tecnico-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(autoTable).toHaveBeenCalledTimes(1);
    const linhas = (autoTable.mock.calls[0][1] as { body: string[][] }).body;
    expect(linhas).toHaveLength(2);
    expect(linhas[0][3]).toBe('Qual a potência para aço?');
    expect(linhas[1][2]).toBe('Assistente');
  });

  it('sem mensagens, gerar PDF avisa e não cria arquivo', () => {
    renderChat({ messages: [], selectedConversationId: 'c1' });

    fireEvent.click(screen.getByRole('button', { name: /gerar pdf/i }));

    expect(salvarPdf).not.toHaveBeenCalled();
  });
});

describe('ChatArea — entrada por voz', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    semWebSpeech();
    ReconhecimentoFalso.ultimo = null;
  });

  it('sem suporte no navegador, o botão avisa em vez de ficar inerte', async () => {
    const { toast } = await import('sonner');
    renderChat();

    fireEvent.click(screen.getByRole('button', { name: /entrada por voz/i }));

    expect(toast.error).toHaveBeenCalledWith(
      'Este navegador não tem reconhecimento de voz. Use Chrome ou Edge.',
    );
  });

  it('com suporte, dita em pt-BR e escreve no campo de mensagem', async () => {
    (window as unknown as Record<string, unknown>).SpeechRecognition = ReconhecimentoFalso;
    const onInputChange = vi.fn();
    renderChat({ onInputChange });

    fireEvent.click(screen.getByRole('button', { name: /entrada por voz/i }));

    const reconhecimento = ReconhecimentoFalso.ultimo;
    expect(reconhecimento).not.toBeNull();
    expect(reconhecimento?.start).toHaveBeenCalledTimes(1);
    expect(reconhecimento?.lang).toBe('pt-BR');

    await act(async () => {
      reconhecimento?.onresult?.({
        resultIndex: 0,
        results: [[{ transcript: 'ajuste a potência ' }]],
      });
    });
    expect(onInputChange).toHaveBeenCalledWith('ajuste a potência');

    await act(async () => {
      reconhecimento?.onend?.();
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /entrada por voz/i })).toHaveAttribute('aria-pressed', 'false'),
    );
  });

  it('segundo clique para o microfone', () => {
    (window as unknown as Record<string, unknown>).SpeechRecognition = ReconhecimentoFalso;
    renderChat();

    const botao = screen.getByRole('button', { name: /entrada por voz/i });
    fireEvent.click(botao);
    fireEvent.click(screen.getByRole('button', { name: /parar entrada por voz/i }));

    expect(ReconhecimentoFalso.ultimo?.stop).toHaveBeenCalledTimes(1);
  });
});
