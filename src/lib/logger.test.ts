import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the Supabase client so we can observe (and control) error_logs inserts.
const insertMock = vi.fn();
const getSessionMock = vi.fn();
const onAuthStateChangeMock = vi.fn();
// O logger assina o listener uma vez por modulo; guardamos o callback fora do
// mock para sobreviver ao mockReset dos testes.
let authCallback: ((event: string, session: unknown) => void) | null = null;
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      insert: insertMock,
    })),
    // Arrow de proposito: a fabrica do mock roda antes dos `const` acima.
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
      onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
        authCallback = callback;
        return onAuthStateChangeMock(callback);
      },
    },
  },
}));

import {
  logger,
  redactUrl,
  resetarUsuarioEmCache,
  deveEnviarAlerta,
  resetarLimiteDeAlertas,
  ALERT_THROTTLE_MS,
  ALERT_MAX_POR_JANELA,
} from './logger';

describe('logger persistence', () => {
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

  it('batches multiple events into a single insert after the debounce window', async () => {
    // Mensagens de texto diferente: eventos iguais passam a ser agrupados pela
    // etapa 028, entao variar so o numero final nao daria tres linhas.
    logger.error('falha de conexao');
    logger.error('resposta lenta');
    logger.error('fila cheia');

    // Nothing flushed synchronously (writes are deferred off the hot path).
    expect(insertMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2100);

    expect(insertMock).toHaveBeenCalledTimes(1);
    const rows = insertMock.mock.calls[0][0];
    expect(Array.isArray(rows)).toBe(true);
    expect(rows).toHaveLength(3);
  });

  // Etapa 028: a mesma falha repetida nao pode gerar uma linha por ocorrencia.
  // Fica no fim do arquivo de proposito: o logger e um modulo, entao a chave que
  // um teste deixou aberta continua valendo para o seguinte dentro da janela.
  it('collapses repeated identical events into one row with an occurrence counter', async () => {
    for (let i = 0; i < 10; i++) {
      logger.error(
        'Acesso negado (403): https://x.supabase.co/rest/v1/jobs',
        { status: 403 },
        'jobsService'
      );
    }
    await vi.advanceTimersByTimeAsync(2100);

    expect(insertMock).toHaveBeenCalledTimes(1);
    const rows = insertMock.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect((rows[0].metadata as Record<string, unknown>).occurrences).toBe(10);
  });

  it('keeps one row per component and level, and normalizes ids and numbers in the key', async () => {
    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    logger.critical(
      'Job validation failed for ID 11111111-1111-1111-1111-111111111111',
      {},
      'jobsService'
    );
    logger.critical(
      'Job validation failed for ID 22222222-2222-2222-2222-222222222222',
      {},
      'jobsService'
    );
    logger.critical(
      'Job validation failed for ID 11111111-1111-1111-1111-111111111111',
      {},
      'authService'
    );
    logger.error(
      'Job validation failed for ID 11111111-1111-1111-1111-111111111111',
      {},
      'jobsService'
    );
    await vi.advanceTimersByTimeAsync(2100);

    const rows = insertMock.mock.calls[0][0];
    expect(rows).toHaveLength(3);
    const sameComponent = rows.filter(
      (r: { component_name: string; metadata?: Record<string, unknown> }) =>
        r.component_name === 'jobsService' && r.metadata?.level === 'critical'
    );
    expect(sameComponent).toHaveLength(1);
    expect(sameComponent[0].metadata?.occurrences).toBe(2);
    consoleErr.mockRestore();
  });

  it('opens a new row once the deduplication window has passed', async () => {
    logger.error('Lockout check returned error', {}, 'authService');
    await vi.advanceTimersByTimeAsync(2100);
    await vi.advanceTimersByTimeAsync(61_000);
    logger.error('Lockout check returned error', {}, 'authService');
    await vi.advanceTimersByTimeAsync(2100);

    expect(insertMock).toHaveBeenCalledTimes(2);
    expect(insertMock.mock.calls[1][0]).toHaveLength(1);
  });

  it('A.23.4: continuacao na mesma janela apos o flush vira uma linha-resumo, nao uma linha por evento', async () => {
    logger.error('Falha persistente de conexao');
    await vi.advanceTimersByTimeAsync(2100);
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock.mock.calls[0][0][0].message).toBe('Falha persistente de conexao');

    insertMock.mockClear();
    for (let i = 0; i < 3; i++) logger.error('Falha persistente de conexao');
    // Nada sai durante a janela: a linha-resumo so fecha no fim dela.
    await vi.advanceTimersByTimeAsync(61_000);

    expect(insertMock).toHaveBeenCalledTimes(1);
    const resumo = insertMock.mock.calls[0][0];
    expect(resumo).toHaveLength(1);
    // 1 da primeira descarga + 3 depois dela: o resumo fecha a janela inteira.
    expect(resumo[0].metadata?.occurrences).toBe(4);
    expect(resumo[0].metadata?.resumo).toBe(true);
  });

  it('nao persiste warn: fica no console e no historico em memoria', async () => {
    // `warn` era 1,3 GB de `error_logs` num banco de 1,4 GB.
    logger.clearHistory();
    logger.warn('aviso que nao vai para o banco', {}, 'volumeDeLogs');
    await vi.advanceTimersByTimeAsync(2100);

    expect(insertMock).not.toHaveBeenCalled();
    expect(logger.getErrorHistory()[0]?.message).toBe(
      'aviso que nao vai para o banco'
    );
  });

  it('does not recurse when the error_logs insert itself fails', async () => {
    // Simulate the telemetry write failing — this must NOT generate more logs.
    insertMock.mockResolvedValueOnce({ error: { message: 'insert failed' } });
    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});

    logger.error('trigger');
    await vi.advanceTimersByTimeAsync(2100);

    // One flush attempt; the failure is reported via console only (no re-insert).
    expect(insertMock).toHaveBeenCalledTimes(1);
    consoleErr.mockRestore();
  });

  it('redacts email addresses from the persisted message and error data', async () => {
    logger.error(
      'Falha ao processar usuario@empresa.com.br',
      new Error(
        'duplicate key value violates unique constraint "profiles_email_key" — Key (email)=(vitima@empresa.com) already exists.'
      )
    );
    await vi.advanceTimersByTimeAsync(2100);

    const row = insertMock.mock.calls[0][0][0];
    expect(row.message).not.toContain('usuario@empresa.com.br');
    expect(row.message).toContain('[REDACTED_EMAIL]');
    expect(JSON.stringify(row.metadata)).not.toContain('vitima@empresa.com');
  });

  it('redacts JWT-shaped tokens', async () => {
    const fakeJwt =
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    logger.error(`Auth failed for token ${fakeJwt}`);
    await vi.advanceTimersByTimeAsync(2100);

    const row = insertMock.mock.calls[0][0][0];
    expect(row.message).not.toContain(fakeJwt);
    expect(row.message).toContain('[REDACTED_TOKEN]');
  });

  it('strips the query string from the persisted url', async () => {
    const originalLocation = window.location.href;
    Object.defineProperty(window, 'location', {
      value: new URL(
        'https://app.fastgravacoes.com.br/reset?token=abc123&email=user@empresa.com'
      ),
      writable: true,
    });

    logger.error('boom');
    await vi.advanceTimersByTimeAsync(2100);

    const row = insertMock.mock.calls[0][0][0];
    expect(row.url).toBe('https://app.fastgravacoes.com.br/reset');
    expect(row.url).not.toContain('token=');

    Object.defineProperty(window, 'location', {
      value: new URL(originalLocation),
      writable: true,
    });
  });

  it('redacts email inside pathological input in linear time (ReDoS guard)', async () => {
    const hostile =
      '%'.repeat(50000) + ' user@empresa.com.br ' + '%'.repeat(50000);
    logger.error(hostile);
    await vi.advanceTimersByTimeAsync(2100);

    const calls = insertMock.mock.calls;
    const row = calls[calls.length - 1][0][0];
    expect(row.message).toContain('[REDACTED_EMAIL]');
    expect(row.message).not.toContain('user@empresa.com.br');
  });

  it('redacts JWT-shaped token inside long plain text', async () => {
    const fakeJwt =
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    logger.error(`${'A'.repeat(20000)}: ${fakeJwt}`);
    await vi.advanceTimersByTimeAsync(2100);

    const calls = insertMock.mock.calls;
    const row = calls[calls.length - 1][0][0];
    expect(row.message).not.toContain(fakeJwt);
    expect(row.message).toContain('[REDACTED_TOKEN]');
  });

  it('redacts JWT-shaped token preceded by plain text', async () => {
    const fakeJwt =
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    logger.error(`token_${fakeJwt}`);
    await vi.advanceTimersByTimeAsync(2100);

    const calls = insertMock.mock.calls;
    const row = calls[calls.length - 1][0][0];
    expect(row.message).not.toContain(fakeJwt);
    expect(row.message).toContain('[REDACTED_TOKEN]');
  });

  it('redacts email followed by sentence punctuation', async () => {
    logger.error('Falha ao processar usuario@empresa.com. Tente novamente.');
    await vi.advanceTimersByTimeAsync(2100);

    const calls = insertMock.mock.calls;
    const row = calls[calls.length - 1][0][0];
    expect(row.message).toContain('[REDACTED_EMAIL]');
    expect(row.message).not.toContain('usuario@empresa.com');
  });

  // Etapa 149: o valor dos filtros das consultas não pode ir para `error_logs`.
  it('redactUrl keeps origin + path and drops the query string and hash', () => {
    expect(
      redactUrl(
        'https://x.supabase.co/rest/v1/profiles?email=eq.a%40b.com&select=*#frag'
      )
    ).toBe('https://x.supabase.co/rest/v1/profiles');
    expect(redactUrl('/rest/v1/orders?status=eq.pending')).toBe(
      '/rest/v1/orders'
    );
  });
});

// AT.52 — o webhook de alerta não pode virar metralhadora em erro de laço.
describe('rate limit dos alertas críticos', () => {
  const AGORA = 1_700_000_000_000;

  beforeEach(() => {
    resetarLimiteDeAlertas();
  });

  it('envia a primeira ocorrência de uma mensagem', () => {
    expect(deveEnviarAlerta('falha x:boom', AGORA)).toBe(true);
  });

  it('bloqueia repetição da mesma mensagem dentro da janela', () => {
    expect(deveEnviarAlerta('falha x:boom', AGORA)).toBe(true);
    expect(deveEnviarAlerta('falha x:boom', AGORA + 59_000)).toBe(false);
  });

  it('libera a mesma mensagem depois de ALERT_THROTTLE_MS', () => {
    expect(deveEnviarAlerta('falha x:boom', AGORA)).toBe(true);
    expect(deveEnviarAlerta('falha x:boom', AGORA + ALERT_THROTTLE_MS)).toBe(
      true
    );
  });

  it('mensagens diferentes passam até o teto da janela', () => {
    for (let i = 0; i < ALERT_MAX_POR_JANELA; i++) {
      expect(deveEnviarAlerta(`falha ${i}:boom`, AGORA + i)).toBe(true);
    }
    expect(
      deveEnviarAlerta('falha nova:boom', AGORA + ALERT_MAX_POR_JANELA)
    ).toBe(false);
  });

  it('teto da janela se abre quando as ocorrências antigas expiram', () => {
    for (let i = 0; i < ALERT_MAX_POR_JANELA; i++) {
      deveEnviarAlerta(`falha ${i}:boom`, AGORA);
    }
    expect(deveEnviarAlerta('falha nova:boom', AGORA + 1)).toBe(false);
    // Depois da janela, uma mensagem diferente (nunca tentada) volta a passar.
    expect(
      deveEnviarAlerta('falha seguinte:boom', AGORA + ALERT_THROTTLE_MS)
    ).toBe(true);
  });

  it('mensagem bloqueada pelo teto não é retentada a cada evento', () => {
    for (let i = 0; i < ALERT_MAX_POR_JANELA; i++) {
      deveEnviarAlerta(`falha ${i}:boom`, AGORA);
    }
    expect(deveEnviarAlerta('falha nova:boom', AGORA + 1)).toBe(false);
    // 30s depois a janela ainda está cheia e a chave já foi marcada: segue bloqueado.
    expect(deveEnviarAlerta('falha nova:boom', AGORA + 30_000)).toBe(false);
  });
});

// A.20.61: o painel de erros filtra `error_logs` por `user_id`. O gravador marcava
// a leitura do id como concluida mesmo quando nao havia sessao, entao tudo que
// fosse registrado antes do login ficava sem dono para sempre e sumia do painel.
describe('logger carimbo de user_id', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    insertMock.mockReset();
    insertMock.mockResolvedValue({ error: null });
    resetarUsuarioEmCache();
    onAuthStateChangeMock.mockReset();
    onAuthStateChangeMock.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    getSessionMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('volta a carimbar o dono depois que a sessao aparece', async () => {
    getSessionMock.mockResolvedValue({ data: { session: null } });
    logger.error('evento antes do login');
    await vi.advanceTimersByTimeAsync(2100);

    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock.mock.calls[0][0][0].user_id ?? null).toBeNull();

    insertMock.mockClear();
    getSessionMock.mockResolvedValue({
      data: { session: { user: { id: 'user-123' } } },
    });
    logger.error('evento depois do login');
    await vi.advanceTimersByTimeAsync(2100);

    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock.mock.calls[0][0][0].user_id).toBe('user-123');
  });

  it('A.20.61: troca o dono carimbado quando a sessao muda sem recarregar a aba', async () => {
    getSessionMock.mockResolvedValue({
      data: { session: { user: { id: 'user-123' } } },
    });
    logger.error('evento do primeiro usuario');
    await vi.advanceTimersByTimeAsync(2100);
    expect(insertMock.mock.calls[0][0][0].user_id).toBe('user-123');

    // Painel aberto: o outro usuario sai sem recarregar a pagina.
    const callback = authCallback;
    expect(callback).toBeTypeOf('function');
    getSessionMock.mockResolvedValue({ data: { session: null } });
    callback?.('SIGNED_OUT', null);

    insertMock.mockClear();
    logger.error('evento depois do logout');
    await vi.advanceTimersByTimeAsync(2100);
    expect(insertMock.mock.calls[0][0][0].user_id ?? null).toBeNull();

    callback?.('SIGNED_IN', { user: { id: 'user-456' } });

    insertMock.mockClear();
    logger.error('evento do segundo usuario');
    await vi.advanceTimersByTimeAsync(2100);
    expect(insertMock.mock.calls[0][0][0].user_id).toBe('user-456');
  });
});
