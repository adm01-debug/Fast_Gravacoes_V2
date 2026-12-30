import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { useSaudeAssistente } from './useSaudeAssistente';

// Função simples em vez de `vi.fn`: o registro de resultados do `vi.fn` acusa
// como não tratada a rejeição que o próprio hook trata.
let chamadas: string[] = [];
let responder: () => Promise<Response>;
vi.mock('@/lib/edgeFunctionFetch', () => ({
  edgeFunctionFetch: (path: string) => {
    chamadas.push(path);
    return responder();
  },
}));

const resposta = (status: number, corpo: unknown) => async () =>
  new Response(JSON.stringify(corpo), { status });

describe('useSaudeAssistente', () => {
  beforeEach(() => {
    chamadas = [];
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [200, { provedor_configurado: true }, 'operacional'],
    [200, { provedor_configurado: false }, 'sem-provedor'],
    [503, { error: 'Servico indisponivel' }, 'indisponivel'],
  ])('resposta %i %o vira %s', async (status, corpo, esperado) => {
    responder = resposta(status, corpo);
    const { result, unmount } = renderHook(() => useSaudeAssistente());
    await waitFor(() => expect(result.current.saude).toBe(esperado));
    expect(chamadas).toContain('technical-assistant?action=health');
    unmount();
  });

  it('erro de rede ou 5xx lancado pelo wrapper vira indisponivel', async () => {
    responder = async () => {
      throw new Error('respondeu 500');
    };
    const { result, unmount } = renderHook(() => useSaudeAssistente());
    await waitFor(() => expect(result.current.saude).toBe('indisponivel'));
    unmount();
  });

  it('edge sem health (400) nao e consultada de novo nem acusa a IA', async () => {
    responder = resposta(400, { error: 'messages obrigatorio' });
    const { result, unmount } = renderHook(() => useSaudeAssistente());
    await waitFor(() => expect(chamadas).toHaveLength(1));
    await act(async () => {
      await result.current.verificar();
    });
    expect(chamadas).toHaveLength(1);
    expect(result.current.saude).toBe('verificando');
    unmount();
  });

  it('nao consulta sem rede e refaz a consulta quando ela volta', async () => {
    const rede = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    responder = resposta(200, { provedor_configurado: true });
    const { result, unmount } = renderHook(() => useSaudeAssistente());
    expect(chamadas).toHaveLength(0);
    rede.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(result.current.saude).toBe('operacional'));
    unmount();
  });

  it('nao consulta com a aba escondida', async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    responder = resposta(200, { provedor_configurado: true });
    const { result, unmount } = renderHook(() => useSaudeAssistente());
    await act(async () => {
      await result.current.verificar();
    });
    expect(chamadas).toHaveLength(0);
    unmount();
  });
});
