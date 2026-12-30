import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const insertMock = vi.fn();
const getSessionMock = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({ insert: insertMock })),
    auth: { getSession: (...args: unknown[]) => getSessionMock(...args) },
  },
}));

import { logger } from './logger';

describe('logger — dedup mantém a contagem depois do flush (A.23.4)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    insertMock.mockReset();
    insertMock.mockResolvedValue({ error: null });
    getSessionMock.mockReset();
    getSessionMock.mockResolvedValue({ data: { session: null } });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('repetições depois do flush viram uma única linha-resumo com o total da janela', async () => {
    const msg = 'A.23.4 falha persistente de gravacao';
    logger.error(msg, {}, 'componenteDedup');

    // Primeira descarga (debounce de 2s): linha unica com 1 ocorrencia.
    await vi.advanceTimersByTimeAsync(2100);
    expect(insertMock).toHaveBeenCalledTimes(1);
    let rows = insertMock.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect(rows[0].metadata.occurrences).toBe(1);

    // Mais 4 repeticoes dentro da janela de 60s, ja com a fila vazia.
    for (let i = 0; i < 4; i++) logger.error(msg, {}, 'componenteDedup');
    await vi.advanceTimersByTimeAsync(500);
    expect(insertMock).toHaveBeenCalledTimes(1);

    // Fim da janela: 2s de debounce + descarga da linha-resumo.
    await vi.advanceTimersByTimeAsync(62_000);
    expect(insertMock).toHaveBeenCalledTimes(2);
    rows = insertMock.mock.calls[1][0];
    expect(rows).toHaveLength(1);
    expect(rows[0].metadata.occurrences).toBe(5);
    expect(rows[0].metadata.resumo).toBe(true);
    expect(typeof rows[0].metadata.last_seen).toBe('string');

    // Depois da janela, a mesma falha abre uma linha nova do zero.
    logger.error(msg, {}, 'componenteDedup');
    await vi.advanceTimersByTimeAsync(2100);
    expect(insertMock).toHaveBeenCalledTimes(3);
    rows = insertMock.mock.calls[2][0];
    expect(rows[0].metadata.occurrences).toBe(1);
    expect(rows[0].metadata.resumo).toBeUndefined();
  });

  it('sem repetição depois do flush não emite linha-resumo', async () => {
    logger.error('A.23.4 falha isolada sem repeticao', {}, 'componenteDedup');
    await vi.advanceTimersByTimeAsync(2100);
    expect(insertMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(62_000);
    expect(insertMock).toHaveBeenCalledTimes(1);
  });
});