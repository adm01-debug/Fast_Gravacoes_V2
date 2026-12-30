import * as Sentry from '@sentry/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { __resetErrorMonitoringForTests, captureException } from '@/lib/errorMonitoring';

vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));

afterEach(() => {
  __resetErrorMonitoringForTests();
  vi.unstubAllEnvs();
});

describe('objeto lançado como erro', () => {
  it('chega ao Sentry só com código e mensagem, nunca o registro inteiro', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://chave@sentry.example/1');
    vi.stubEnv('PROD', true);
    // A primeira chamada só carrega o SDK.
    captureException('aquecimento', { boundary: 'window' });
    await vi.dynamicImportSettled();
    captureException(
      { code: '23505', message: 'duplicado', cliente: 'Maria' },
      { boundary: 'window' },
    );
    const enviado = vi.mocked(Sentry.captureException).mock.calls.at(-1)?.[0] as Error;
    expect(enviado.message).toBe('23505 duplicado');
  });
});
