import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ChatArea } from './ChatArea';
import type { TechnicalMessage } from '@/hooks/useTechnicalConversations';

// O ChatArea alimenta o apply de parametros com as OS abertas (useJobs).
vi.mock('@/features/jobs/hooks/useJobs', () => ({
  useJobs: () => ({ data: [], isLoading: false, error: null }),
}));
vi.mock('./FileAnalyzer', () => ({ FileAnalyzer: () => <div /> }));
vi.mock('./ChatMessage', () => ({
  ChatMessage: ({ content }: { content: string }) => <div>{content}</div>,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
const { salvarPdf, autoTable } = vi.hoisted(() => ({ salvarPdf: vi.fn(), autoTable: vi.fn() }));
vi.mock('jspdf-autotable', () => ({ default: autoTable }));
// jsPDF real depende de canvas/medidas que o jsdom não tem; o teste verifica
// que o clique chega até ele, não o layout do PDF.
vi.mock('jspdf', () => ({
  default: vi.fn(function () {
    return {
      setFontSize: vi.fn(),
      setTextColor: vi.fn(),
      setFont: vi.fn(),
      text: vi.fn(),
      addPage: vi.fn(),
      save: salvarPdf,
      splitTextToSize: vi.fn((t: string) => [t]),
    };
  }),
}));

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
    // Cada parte sai com quem falou e a data, que e como o time cola o
    // historico num chamado.
    const copiado = escrever.mock.calls[0][0] as string;
    expect(copiado).toContain('Comece com 70% e ajuste.');
    expect(copiado).toMatch(/^USU.*RIO \(/);
    expect(copiado).toContain('ASSISTENTE (');
    expect(copiado).toContain('---');
  });

  it('sem mensagens, o botão de copiar fica desabilitado', () => {
    renderChat({ messages: [], selectedConversationId: 'c1' });

    const botao = screen.queryByRole('button', { name: /copiar tudo/i });
    if (botao) expect(botao).toBeDisabled();
  });

  it('o microfone e o "Gerar PDF Técnico" existem e têm ação real', async () => {
    const { default: jsPDF } = await import('jspdf');
    // jsdom não tem Web Speech API: declaramos suporte para conferir que o
    // microfone aparece quando o navegador pode de fato ouvir.
    vi.stubGlobal(
      'SpeechRecognition',
      class {
        continuous = false;
        interimResults = false;
        lang = '';
        onresult = null;
        onerror = null;
        onend = null;
        start() {}
        stop() {}
      },
    );
    try {
      renderChat();

      const pdf = screen.getByRole('button', { name: /gerar pdf/i });
      expect(pdf).toBeEnabled();
      fireEvent.click(pdf);
      await waitFor(() => expect(vi.mocked(jsPDF)).toHaveBeenCalled());

      expect(screen.queryByLabelText(/entrada por voz/i)).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sem suporte do navegador, o microfone avisa em vez de sumir', async () => {
    const { toast } = await import('sonner');
    renderChat();
    const mic = screen.getByLabelText(/entrada por voz/i);
    fireEvent.click(mic);
    // O botao continua visivel: sumir sem explicacao fazia o operador achar
    // que o recurso nao existia. O clique diz o que falta.
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/n.o tem reconhecimento de voz/i)));
  });
});

describe('ChatArea — PDF técnico', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('"Gerar PDF Técnico" gera o arquivo com a conversa numerada', async () => {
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

  it('sem mensagens, gerar PDF avisa e não cria arquivo', async () => {
    const { toast } = await import('sonner');
    renderChat({ messages: [], selectedConversationId: 'c1' });

    fireEvent.click(screen.getByRole('button', { name: /gerar pdf/i }));

    expect(toast.info).toHaveBeenCalledWith('Não há conversa para exportar.');
    expect(salvarPdf).not.toHaveBeenCalled();
    expect(autoTable).not.toHaveBeenCalled();
  });
});

describe('ChatArea — entrada por voz', () => {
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

  beforeEach(() => {
    vi.clearAllMocks();
    ReconhecimentoFalso.ultimo = null;
    vi.stubGlobal('SpeechRecognition', ReconhecimentoFalso);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('com suporte, dita em pt-BR e escreve no campo de mensagem', async () => {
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
    renderChat();

    fireEvent.click(screen.getByRole('button', { name: /entrada por voz/i }));
    expect(screen.getByRole('button', { name: /parar entrada por voz/i })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /parar entrada por voz/i }));

    expect(ReconhecimentoFalso.ultimo?.stop).toHaveBeenCalledTimes(1);
  });
});
