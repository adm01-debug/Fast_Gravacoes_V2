import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const getSession = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: () => getSession() } },
}));

import { edgeFunctionFetch, parseRetryAfterMs } from './edgeFunctionFetch';

function resposta(status: number, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify({ ok: status < 400 }), { status, headers });
}

beforeEach(() => {
  getSession.mockReset();
  getSession.mockResolvedValue({ data: { session: { access_token: 'token-1' } } });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('edgeFunctionFetch (A.13.80)', () => {
  it('envia x-request-id proprio em cada chamada', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(200));

    await edgeFunctionFetch('minha-funcao');
    await edgeFunctionFetch('minha-funcao');

    const primeiro = (fetchMock.mock.calls[0][1]?.headers as Record<string, string>)['x-request-id'];
    const segundo = (fetchMock.mock.calls[1][1]?.headers as Record<string, string>)['x-request-id'];
    expect(primeiro).toBeTruthy();
    expect(segundo).toBeTruthy();
    expect(primeiro).not.toBe(segundo);
  });

  it('respeita Retry-After curto: espera e repete uma vez', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(resposta(429, { 'Retry-After': '2' }))
      .mockResolvedValueOnce(resposta(200));

    const promessa = edgeFunctionFetch('limitada');
    await vi.advanceTimersByTimeAsync(2000);
    const respostaFinal = await promessa;

    expect(respostaFinal.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('nao repete quando o Retry-After passa do teto', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(429, { 'Retry-After': '3600' }));
    const respostaFinal = await edgeFunctionFetch('limitada');
    expect(respostaFinal.status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sem Retry-After devolve o 429 sem repetir', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(429));
    const respostaFinal = await edgeFunctionFetch('limitada');
    expect(respostaFinal.status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('interpreta Retry-After em segundos e em data HTTP', () => {
    expect(parseRetryAfterMs('30')).toBe(30_000);
    expect(parseRetryAfterMs(null)).toBeNull();
    expect(parseRetryAfterMs('nao-e-data')).toBeNull();
    const agora = Date.parse('2026-12-22T10:00:00Z');
    expect(parseRetryAfterMs('Tue, 22 Dec 2026 10:00:05 GMT', agora)).toBe(5_000);
  });
});
