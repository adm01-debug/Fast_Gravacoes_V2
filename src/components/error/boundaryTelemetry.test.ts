import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const reportException = vi.fn();
const loggerError = vi.fn();
const captureException = vi.fn();
const insert = vi.fn().mockResolvedValue({ error: null });
const getUser = vi.fn().mockResolvedValue({ data: { user: { id: 'u1' } } });

vi.mock('@/lib/crashReporting', () => ({ reportException: (...a: unknown[]) => reportException(...a) }));
vi.mock('@/lib/logger', () => ({
  logger: { error: (...a: unknown[]) => loggerError(...a), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock('@/lib/errorMonitoring', () => ({ captureException: (...a: unknown[]) => captureException(...a) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: () => getUser() },
    from: () => ({ insert: (row: unknown) => insert(row) }),
  },
}));

import { registrarErroNoBanco, reportarErroDeBoundary } from './boundaryTelemetry';

describe('boundaryTelemetry (A.18b.38)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reporta o mesmo erro ao Sentry, ao logger e ao monitoramento com o escopo do limite', async () => {
    const erro = new Error('quebrou');
    reportarErroDeBoundary('section-error-boundary', erro, { componentStack: 'stack' }, 'seção KPI');

    expect(reportException).toHaveBeenCalledWith(erro, {
      source: 'section-error-boundary',
      componentStack: 'stack',
    });
    expect(loggerError).toHaveBeenCalledWith('[section-error-boundary] seção KPI', erro, 'seção KPI');
    await vi.waitFor(() =>
      expect(captureException).toHaveBeenCalledWith(erro, {
        boundary: 'section-error-boundary',
        componentStack: 'stack',
      }),
    );
  });

  it('grava em error_logs com o nome do limite e os metadados padronizados', async () => {
    const erro = new Error('falhou');
    await registrarErroNoBanco('AuthErrorBoundary', erro, { componentStack: 'stack' }, { extra: 1 });

    expect(insert).toHaveBeenCalledTimes(1);
    const linha = insert.mock.calls[0][0] as Record<string, unknown>;
    expect(linha.message).toBe('falhou');
    expect(linha.component_name).toBe('AuthErrorBoundary');
    expect(linha.user_id).toBe('u1');
    expect((linha.metadata as Record<string, unknown>).componentStack).toBe('stack');
    expect((linha.metadata as Record<string, unknown>).extra).toBe(1);
  });

  it('nunca lanca quando a gravacao falha', async () => {
    insert.mockRejectedValueOnce(new Error('sem rede'));
    await expect(registrarErroNoBanco('ErrorBoundary', new Error('x'))).resolves.toBeUndefined();
  });
});