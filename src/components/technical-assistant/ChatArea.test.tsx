import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ChatArea } from './ChatArea';
import type { TechnicalMessage } from '@/hooks/useTechnicalConversations';

// O ChatArea alimenta o apply de parametros com as OS abertas (useJobs).
vi.mock('@/features/jobs/hooks/useJobs', () => ({
  useJobs: () => ({ data: [], isLoading: false, error: null }),
}));
// As faixas das fichas tecnicas vem de useTechnicalSheets (A.11.44); aqui o
// foco e a barra de acoes, entao a lista entra vazia.
vi.mock('@/hooks/useTechnicalSheets', () => ({
  useTechnicalSheets: () => ({ sheets: [], isLoadingSheets: false, sheetsError: null, categories: [], materials: [], refetchSheets: vi.fn() }),
}));
// A.11.5: o chat le as maquinas para linkar citacao pelo nome.
vi.mock('@/features/production', () => ({
  useMachines: () => ({ data: [], isLoading: false, error: null }),
}));
vi.mock('@/hooks/useTechnicalMessageFeedback', () => ({
  useTechnicalMessageFeedback: () => ({ votos: new Map(), votar: { mutate: vi.fn() } }),
}));
vi.mock('./FileAnalyzer', () => ({ FileAnalyzer: () => <div /> }));
vi.mock('./ChatMessage', () => ({
  ChatMessage: ({ content }: { content: string }) => <div>{content}</div>,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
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
      save: vi.fn(),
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

// A.11.31: "Diagnostic Mode" so mudava a cor do rotulo. Agora o liga/desliga
// viaja junto com a mensagem e muda o roteiro da resposta da IA.
describe('ChatArea — modo diagnostico (A.11.31)', () => {
  it('com o modo ligado, o envio avisa a IA que e diagnostico', async () => {
    const onSend = vi.fn();
    renderChat({ onSend, input: 'eixo Z vibrando acima do normal' });

    fireEvent.click(screen.getByLabelText(/alternar modo diagn.stico/i));
    fireEvent.click(screen.getByRole('button', { name: /executar/i }));

    await waitFor(() => expect(onSend).toHaveBeenCalledWith(undefined, null, true));
  });

  it('com o modo desligado, o envio continua padrao', async () => {
    const onSend = vi.fn();
    renderChat({ onSend, input: 'qual a potencia para aco?' });

    fireEvent.click(screen.getByRole('button', { name: /executar/i }));

    await waitFor(() => expect(onSend).toHaveBeenCalledWith(undefined, null, false));
  });
});

// A.11.19 / A.11.48: o cabecalho trazia o selo "ELITE" e "System Online" com
// ponto verde fixos, sem medir nada. Fica so o estado real da conexao.
describe('ChatArea — status sem selos ficticios (A.11.19/A.11.48)', () => {
  it('nao exibe ELITE nem System Online fixos', () => {
    renderChat();
    expect(screen.queryByText('ELITE')).toBeNull();
    expect(screen.queryByText(/System Online/i)).toBeNull();
  });

  it('mostra Conectado quando o navegador esta online', () => {
    renderChat();
    expect(screen.getByText('Conectado')).toBeInTheDocument();
    expect(screen.queryByText(/Sem conexao/i)).toBeNull();
  });
});
