import { describe, expect, it } from 'vitest';
import { shouldRetry } from './queryConfig';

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
