import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Sentry from '@sentry/react';

vi.mock('@sentry/react', () => ({
  addBreadcrumb: vi.fn(),
  captureMessage: vi.fn(),
}));

type Telemetria = typeof import('@/lib/navTelemetry');

/**
 * `enabled` é decidido na carga do módulo (DSN + PROD), então cada caso
 * carrega o módulo de novo com o ambiente já trocado.
 */
async function carregarTelemetria(ativa = true): Promise<Telemetria> {
  vi.resetModules();
  vi.stubEnv('VITE_SENTRY_DSN', ativa ? 'https://chave@sentry.example/1' : '');
  vi.stubEnv('PROD', ativa);
  return import('@/lib/navTelemetry');
}

const mensagens = () =>
  vi.mocked(Sentry.captureMessage).mock.calls.map(([msg]) => String(msg));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('A.23.19 — sequência de voltas (usuário preso)', () => {
  it('emite nav.back.streak exatamente na terceira volta seguida', async () => {
    const t = await carregarTelemetria();
    t.trackNavBack('button', 'history');
    t.trackNavBack('swipe', 'history');
    expect(mensagens()).not.toContain('nav.back.streak');
    t.trackNavBack('hotkey', 'history');
    expect(mensagens().filter((m) => m === 'nav.back.streak')).toHaveLength(1);
    expect(t.sequenciaDeVoltasAtual()).toBe(3);
  });

  it('pageview zera a sequência, então voltas depois de navegar não contam como presas', async () => {
    const t = await carregarTelemetria();
    t.trackNavBack('button', 'history');
    t.trackNavBack('button', 'history');
    t.trackNavEvent('pageview', { path: '/jobs' });
    expect(t.sequenciaDeVoltasAtual()).toBe(0);
    t.trackNavBack('breadcrumb', 'history');
    expect(mensagens()).not.toContain('nav.back.streak');
  });

  it('sem DSN não emite evento nem breadcrumb, mas a sequência continua contando', async () => {
    const t = await carregarTelemetria(false);
    t.trackNavBack('button', 'fallback');
    t.trackNavBack('button', 'fallback');
    t.trackNavBack('button', 'fallback');
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(Sentry.addBreadcrumb).not.toHaveBeenCalled();
    expect(t.sequenciaDeVoltasAtual()).toBe(3);
  });
});

describe('A.23.23 — rage click', () => {
  it('três cliques no mesmo ponto em menos de 1s disparam', async () => {
    const t = await carregarTelemetria();
    t.resetarDetectorDeCliques();
    t.registrarClique({ clientX: 100, clientY: 200, timeStamp: 1000 });
    t.registrarClique({ clientX: 102, clientY: 203, timeStamp: 1200 });
    t.registrarClique({ clientX: 101, clientY: 199, timeStamp: 1400 });
    expect(mensagens()).toContain('nav.rageclick');
  });

  it('cliques espalhados pela tela ou lentos não disparam', async () => {
    const t = await carregarTelemetria();
    t.resetarDetectorDeCliques();
    t.registrarClique({ clientX: 10, clientY: 10, timeStamp: 1000 });
    t.registrarClique({ clientX: 400, clientY: 300, timeStamp: 1100 });
    t.registrarClique({ clientX: 300, clientY: 900, timeStamp: 1200 });
    expect(mensagens()).not.toContain('nav.rageclick');

    t.resetarDetectorDeCliques();
    t.registrarClique({ clientX: 50, clientY: 50, timeStamp: 1000 });
    t.registrarClique({ clientX: 50, clientY: 50, timeStamp: 5000 });
    t.registrarClique({ clientX: 50, clientY: 50, timeStamp: 9000 });
    expect(mensagens()).not.toContain('nav.rageclick');
  });

  it('não repete o alerta dentro de 5s (evita enxurrada no clique duplo rápido)', async () => {
    const t = await carregarTelemetria();
    t.resetarDetectorDeCliques();
    for (const ms of [1000, 1100, 1200, 1300, 1400, 1500]) {
      t.registrarClique({ clientX: 80, clientY: 80, timeStamp: ms });
    }
    expect(mensagens().filter((m) => m === 'nav.rageclick')).toHaveLength(1);
  });
});

describe('A.23.21 / A.23.24 — eventos contáveis de tela e de funil', () => {
  it('nav.404 leva o caminho e flow.step leva etapa/total', async () => {
    const t = await carregarTelemetria();
    t.trackNav404('/relatorios/antigo');
    t.trackFlowStep('nova-ordem', 2, 4, 'Cliente');

    const [primeira, segunda] = vi.mocked(Sentry.captureMessage).mock.calls;
    expect(String(primeira[0])).toBe('nav.404');
    expect((primeira[1] as { extra: { pathname: string } }).extra.pathname).toBe('/relatorios/antigo');
    // flow.step é amostrado em 10%: pode não emitir; o breadcrumb é sempre gravado.
    expect(String(segunda?.[0] ?? 'flow.step')).toBe('flow.step');
    expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('flow.step nova-ordem 2/4') }),
    );
  });

  it('medirTempoAtePrimeiraAcao registra breadcrumb com a rota medida', async () => {
    const t = await carregarTelemetria();
    t.medirTempoAtePrimeiraAcao('/jobs', 1234.6);
    expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'nav.firstaction /jobs 1235ms' }),
    );
  });
});
