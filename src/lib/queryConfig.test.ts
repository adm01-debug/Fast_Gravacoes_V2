import { afterEach, describe, expect, it, vi } from 'vitest';
import { shouldRetry } from './queryConfig';

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
  },
}));

// Carregado depois do mock: `queryConfig` puxa `errorHandling`, que importa o
// `toast` do sonner no topo do modulo.
const { reportQueryError, limparJanelaDeduplicacao } = await import('./queryConfig');
const { toast } = await import('sonner');
const toastError = vi.mocked(toast.error);

describe('shouldRetry (etapa 045)', () => {
  it('nao repete consulta que o AppError marcou como nao repetivel', () => {
    const erro = {
      message: 'Failed to fetch dados da OS',
      code: 'PGRST116',
      retryable: false,
    };

    // Sem o tratamento do AppError a mensagem com "fetch" cairia na regra de
    // rede e a consulta seria feita 3 vezes a mais, sempre negada.
    expect(shouldRetry(erro)).toBe(false);
  });

  it('continua repetindo quando o AppError marcou o erro como repetivel', () => {
    const erro = { message: 'indisponivel', code: 'SERVICE_UNAVAILABLE', retryable: true };
    expect(shouldRetry(erro)).toBe(true);
  });

  it('mantem a classificacao por mensagem para erros sem AppError', () => {
    expect(shouldRetry(new Error('permission denied for table jobs'))).toBe(false);
    expect(shouldRetry(new Error('fetch failed'))).toBe(true);
  });
});

describe('reportQueryError (etapa 077)', () => {
  afterEach(() => {
    toastError.mockClear();
    // A janela de deduplicacao e de modulo: sem limpar, um teste silencia o
    // aviso do proximo.
    limparJanelaDeduplicacao();
  });

  it('avisa o usuario quando uma consulta falha', async () => {
    reportQueryError(new Error('falha de rede ao carregar OS'));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
  });

  it('nao repete o aviso do mesmo tipo de erro dentro da janela de deduplicacao', async () => {
    // Sessao expirada derruba varias consultas ao mesmo tempo; sem a janela o
    // usuario receberia um aviso por consulta.
    reportQueryError(new Error('unexpected'));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    reportQueryError(new Error('unexpected'));
    await new Promise(r => setTimeout(r, 50));
    expect(toastError, 'dedup do mesmo codigo').toHaveBeenCalledTimes(1);
    reportQueryError(new Error('failed to fetch /rest/v1/jobs'));
    reportQueryError(new Error('failed to fetch /rest/v1/machines'));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledTimes(2));
    // A janela ja passou de um erro de rede para o outro: o segundo nao avisa.
    expect(toastError).toHaveBeenCalledTimes(2);
  });
});