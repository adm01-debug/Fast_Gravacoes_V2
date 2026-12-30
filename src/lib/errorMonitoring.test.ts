import { describe, it, expect, beforeEach, vi } from 'vitest';

// Etapa 210 (OBS-01): o envio ao monitoramento externo precisa acontecer,
// mandar o mesmo erro uma vez so, e nao vazar a query string da URL.
describe('captureException', () => {
  const sent: Array<{ error: unknown; context: { boundary: string; componentStack?: string | null } }> = [];

  beforeEach(async () => {
    sent.length = 0;
    const mod = await import('./errorMonitoring');
    mod.__resetErrorMonitoringForTests();
    mod.__setErrorForwarderForTests((error, context) => sent.push({ error, context }));
  });

  it('entrega o erro ao destino externo com o nome do limite', async () => {
    const { captureException } = await import('./errorMonitoring');
    const boom = new Error('falha ao carregar a tela');

    captureException(boom, { boundary: 'GlobalErrorBoundary', componentStack: 'em Dashboard' });

    expect(sent).toHaveLength(1);
    expect(sent[0].error).toBe(boom);
    expect(sent[0].context.boundary).toBe('GlobalErrorBoundary');
    expect(sent[0].context.componentStack).toBe('em Dashboard');
  });

  it('nao envia duas vezes o mesmo erro na janela de duplicidade', async () => {
    const { captureException } = await import('./errorMonitoring');

    captureException(new Error('mesmo defeito'), { boundary: 'window' });
    captureException(new Error('mesmo defeito'), { boundary: 'window' });

    expect(sent).toHaveLength(1);
  });

  it('nao reenvia o erro que o limite ja mandou por reportException (canal do crashReporting)', async () => {
    const { captureException } = await import('./errorMonitoring');
    const { reportException } = await import('./crashReporting');
    const boom = new Error('erro de render');

    reportException(boom, { source: 'global-error-boundary' });
    captureException(boom, { boundary: 'global-error-boundary' });

    expect(sent).toHaveLength(0);
  });

  it('envia de novo depois de acabar a janela de duplicidade', async () => {
    const { captureException } = await import('./errorMonitoring');
    const agora = Date.now();
    const spy = vi.spyOn(Date, 'now').mockReturnValue(agora);

    captureException(new Error('repete a cada minuto'), { boundary: 'window' });
    spy.mockReturnValue(agora + 11_000);
    captureException(new Error('repete a cada minuto'), { boundary: 'window' });
    spy.mockRestore();

    expect(sent).toHaveLength(2);
  });

  it('distingue o mesmo texto vindo de limites diferentes', async () => {
    const { captureException } = await import('./errorMonitoring');

    captureException(new Error('falhou'), { boundary: 'GlobalErrorBoundary' });
    captureException(new Error('falhou'), { boundary: 'AuthErrorBoundary' });

    expect(sent).toHaveLength(2);
  });

  it('o contexto enviado nao carrega query string nem dados de pessoa', async () => {
    const { captureException } = await import('./errorMonitoring');

    captureException(new Error('falhou'), { boundary: 'window' });

    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0].context)).not.toContain('?');
    expect(JSON.stringify(sent[0].context)).not.toContain('@');
  });
});