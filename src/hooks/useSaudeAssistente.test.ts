import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const edgeFunctionFetch = vi.fn();
vi.mock('@/lib/edgeFunctionFetch', () => ({
  edgeFunctionFetch: (...args: unknown[]) => edgeFunctionFetch(...args),
}));

import { useSaudeAssistente } from './useSaudeAssistente';

const resposta = (status: number, corpo: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => corpo,
});

describe('useSaudeAssistente', () => {
  beforeEach(() => {
    // mockReset limpa a implementacao; sem default o mock devolve undefined e
    // a rejeicao pendente do teste anterior vaza como unhandled rejection.
    edgeFunctionFetch.mockReset();
    edgeFunctionFetch.mockResolvedValue(resposta(200, { ok: true, provedor_configurado: true }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reporta operacional quando a edge responde 200 com provedor configurado', async () => {
    edgeFunctionFetch.mockResolvedValue(resposta(200, { ok: true, provedor_configurado: true }));
    const { result } = renderHook(() => useSaudeAssistente(60_000));
    await waitFor(() => expect(result.current.saude).toBe('operacional'));
    expect(edgeFunctionFetch).toHaveBeenCalledWith('technical-assistant?action=health', {}, { respostaCrua: true });
  });

  it('distingue falta de provedor de IA (503 com provedor_configurado=false)', async () => {
    edgeFunctionFetch.mockResolvedValue(resposta(503, { ok: false, provedor_configurado: false }));
    const { result } = renderHook(() => useSaudeAssistente(60_000));
    await waitFor(() => expect(result.current.saude).toBe('sem-provedor'));
  });

  it('marca indisponivel quando a chamada falha de rede', async () => {
    edgeFunctionFetch.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useSaudeAssistente(60_000));
    await waitFor(() => expect(result.current.saude).toBe('indisponivel'));
  });

  it('nao diz operacional quando a edge responde mas ok=false', async () => {
    edgeFunctionFetch.mockResolvedValue(resposta(200, { ok: false, provedor_configurado: true }));
    const { result } = renderHook(() => useSaudeAssistente(60_000));
    await waitFor(() => expect(result.current.saude).toBe('indisponivel'));
  });
});
