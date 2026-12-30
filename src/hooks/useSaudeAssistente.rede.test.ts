import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { useSaudeAssistente } from './useSaudeAssistente';

// Simula só a rede: o `edgeFunctionFetch` real roda por baixo. Com ele simulado,
// o 503 {provedor_configurado:false} parecia chegar ao hook, mas em produção o
// wrapper lançava antes e a tela dizia "Instável".
const rede = vi.fn();

const semProvedor = async () =>
  new Response(
    JSON.stringify({ ok: false, provedor: 'lovable-ai', provedor_configurado: false }),
    { status: 503, headers: { 'Content-Type': 'application/json' } },
  );

describe('useSaudeAssistente (rede simulada)', () => {
  beforeEach(() => {
    rede.mockReset();
    vi.stubGlobal('fetch', rede);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('503 sem provedor vira sem-provedor, também depois de várias consultas', async () => {
    rede.mockImplementation(semProvedor);
    const { result, unmount } = renderHook(() => useSaudeAssistente());
    await waitFor(() => expect(result.current.saude).toBe('sem-provedor'));

    // Mais de 5 respostas 503 não podem abrir o circuito e trocar o estado.
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await result.current.verificar();
      });
    }

    expect(result.current.saude).toBe('sem-provedor');
    expect(rede).toHaveBeenCalledTimes(7);
    const [url, init] = rede.mock.calls[0];
    expect(String(url)).toContain('/functions/v1/technical-assistant?action=health');
    expect(init.headers).toHaveProperty('apikey');
    unmount();
  });

  it('503 sem dizer nada do provedor continua indisponivel', async () => {
    rede.mockImplementation(async () => new Response('Bad Gateway', { status: 503 }));
    const { result, unmount } = renderHook(() => useSaudeAssistente());
    await waitFor(() => expect(result.current.saude).toBe('indisponivel'));
    unmount();
  });

  it('falha de rede continua indisponivel', async () => {
    rede.mockRejectedValue(new TypeError('Failed to fetch'));
    const { result, unmount } = renderHook(() => useSaudeAssistente());
    await waitFor(() => expect(result.current.saude).toBe('indisponivel'));
    unmount();
  });
});
