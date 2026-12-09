import { describe, it, expect, vi, beforeEach } from 'vitest';

const captureException = vi.fn();
vi.mock('@sentry/react', () => ({
  captureException: (...args: unknown[]) => captureException(...args),
}));

import { reportException } from './crashReporting';

describe('reportException (etapa 210)', () => {
  beforeEach(() => {
    captureException.mockClear();
  });

  it('envia o erro com a origem como tag e o componentStack do React', () => {
    const error = new Error('falha de render');
    reportException(error, { source: 'global-error-boundary', componentStack: ' at App' });

    expect(captureException).toHaveBeenCalledTimes(1);
    const [sent, options] = captureException.mock.calls[0];
    expect(sent).toBe(error);
    expect(options).toMatchObject({
      tags: { source: 'global-error-boundary' },
      contexts: { react: { componentStack: ' at App' } },
    });
  });

  it('não reporta o mesmo erro duas vezes (boundary externo + interno)', () => {
    const error = new Error('duplicado');
    reportException(error, { source: 'global-error-boundary' });
    reportException(error, { source: 'auth-error-boundary' });
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it('normaliza valores lançados que não são Error', () => {
    reportException('texto jogado', { source: 'window-error' });
    const [sent] = captureException.mock.calls[0];
    expect(sent).toBeInstanceOf(Error);
    expect((sent as Error).message).toBe('texto jogado');
  });

  it('engole falha do próprio monitoramento', () => {
    captureException.mockImplementationOnce(() => {
      throw new Error('sentry fora do ar');
    });
    expect(() => reportException(new Error('original'), { source: 'window-error' })).not.toThrow();
  });
});
