// A.22.17 / A.22b.66: useVoiceCommands e VoiceButton com um SpeechRecognition falso.
// A logica dos comandos tem teste em lib/comandosDeVoz.test.ts; aqui e a ligacao
// entre o reconhecimento, a navegacao e o texto de resposta.
//
// NAO coberto: o ciclo do microfone dentro do VoiceButton. O componente passa
// `commands` novo a cada render, o hook recria o reconhecimento e chama stop()
// logo apos start(). Os testes do botao entregam o resultado na instancia atual.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, renderHook, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useVoiceCommands, VoiceButton } from './VoiceCommands';

const { papel, contagemMock, toastErrorMock } = vi.hoisted(() => ({
  papel: { atual: 'coordinator' },
  contagemMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { error: toastErrorMock } }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: papel.atual }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: contagemMock }) }) },
}));

class ReconhecimentoFalso {
  static instancias: ReconhecimentoFalso[] = [];
  continuous = false;
  interimResults = false;
  lang = '';
  onresult: ((evento: unknown) => void) | null = null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  constructor() {
    ReconhecimentoFalso.instancias.push(this);
  }
}

const atual = () => ReconhecimentoFalso.instancias[ReconhecimentoFalso.instancias.length - 1];

function falar(texto: string, isFinal = true) {
  act(() => {
    atual().onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: texto }], { isFinal })] });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  ReconhecimentoFalso.instancias = [];
  papel.atual = 'coordinator';
  vi.stubGlobal('SpeechRecognition', ReconhecimentoFalso);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useVoiceCommands', () => {
  const abrir = vi.fn();
  const comandos = [{ pattern: /abrir (.+)/i, action: (m: RegExpMatchArray) => abrir(m[1]), description: 'abrir' }];
  const montar = () => renderHook(() => useVoiceCommands({ commands: comandos }));

  it('sem a API do navegador informa que não há suporte e não quebra ao ligar', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    const { result } = montar();

    act(() => result.current.startListening());

    expect(result.current.isSupported).toBe(false);
    expect(result.current.isListening).toBe(false);
  });

  it('configura pt-BR e alterna entre ouvir e parar', () => {
    const { result } = montar();
    expect(result.current.isSupported).toBe(true);
    expect(atual().lang).toBe('pt-BR');

    act(() => result.current.toggleListening());
    expect(atual().start).toHaveBeenCalledTimes(1);
    expect(result.current.isListening).toBe(true);

    act(() => result.current.toggleListening());
    expect(atual().stop).toHaveBeenCalledTimes(1);
    expect(result.current.isListening).toBe(false);
  });

  it('só executa o comando no resultado final, com o trecho capturado', () => {
    const { result } = montar();

    falar('Abrir Kanban', false);
    expect(result.current.transcript).toBe('abrir kanban');
    expect(abrir).not.toHaveBeenCalled();

    falar('Abrir Kanban');
    expect(abrir).toHaveBeenCalledWith('kanban');
  });

  it('erro do reconhecimento desliga o microfone e avisa', () => {
    const { result } = montar();
    act(() => result.current.startListening());

    act(() => atual().onerror?.());

    expect(result.current.isListening).toBe(false);
    expect(toastErrorMock).toHaveBeenCalledWith('Erro no reconhecimento de voz', expect.anything());
  });
});

describe('VoiceButton', () => {
  function EspiaoUrl() {
    return <span data-testid="url">{useLocation().pathname}</span>;
  }
  const renderizar = (onCommand?: (t: string) => void) =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/inicio']}>
          <VoiceButton onCommand={onCommand} />
          <EspiaoUrl />
        </MemoryRouter>
      </QueryClientProvider>,
    );

  it('não aparece em navegador sem reconhecimento de voz', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    renderizar();

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('"ir para kanban" navega e informa o comando', () => {
    const onCommand = vi.fn();
    renderizar(onCommand);
    expect(screen.getByRole('button', { name: 'Ativar comando de voz' })).toHaveAttribute('aria-pressed', 'false');

    falar('ir para kanban');

    expect(screen.getByTestId('url').textContent).toBe('/kanban');
    expect(screen.getByText('Abrindo Kanban.')).toBeInTheDocument();
    expect(onCommand).toHaveBeenCalledWith('navigate:/kanban');
  });

  it('tela restrita ao perfil não navega', () => {
    papel.atual = 'operator';
    renderizar();

    falar('abrir gêmeo digital');

    expect(screen.getByTestId('url').textContent).toBe('/inicio');
    expect(screen.getByText(/é restrita ao seu perfil/)).toBeInTheDocument();
  });

  it('a contagem de OS em produção vem do banco', async () => {
    contagemMock.mockResolvedValue({ count: 3, error: null });
    renderizar();

    falar('quantos jobs em produção');

    expect(await screen.findByText(/\b3\b/)).toBeInTheDocument();
  });

  it('falha na consulta é dita ao usuário, sem número inventado', async () => {
    contagemMock.mockResolvedValue({ count: null, error: new Error('rede fora') });
    renderizar();

    falar('quantos jobs em produção');

    expect(await screen.findByText('Não consegui consultar as OS em produção agora.')).toBeInTheDocument();
  });
});
