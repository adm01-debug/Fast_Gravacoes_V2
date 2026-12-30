import * as Sentry from '@sentry/react';

/**
 * Etapa 210 — canal único de exceção não tratada para o monitoramento externo.
 *
 * Antes desta função, Sentry era inicializado em `main.tsx` mas só recebia
 * Web Vitals, violações de CSP e breadcrumbs de navegação: nenhuma exceção
 * real (erro de render capturado por ErrorBoundary ou `window.onerror`) saía
 * do navegador. `captureException` sem `init()` é no-op silencioso, então a
 * função já nasce segura quando `VITE_SENTRY_DSN` não está configurado.
 *
 * Concentrar o envio aqui garante que cada exceção seja reportada uma única
 * vez, mesmo que mais de um ponto da UI a veja (boundary externo + interno).
 */

export interface CrashContext {
  /** Origem do reporte — vira tag `source` no monitoramento. */
  source:
    | 'global-error-boundary'
    | 'auth-error-boundary'
    | 'route-error-boundary'
    | 'section-error-boundary'
    | 'component-error-boundary'
    | 'window-error'
    | 'unhandled-rejection';
  componentStack?: string | null;
  /** Dados extras já sanitizados (sem PII — ver logger.ts). */
  extra?: Record<string, unknown>;
}

const reported = new WeakSet<object>();
const MAX_TRACKED = 500;
const reportedFallback: string[] = [];

function alreadyReported(error: unknown): boolean {
  // Erros são objetos: WeakSet cobre o caso normal sem reter memória.
  if (error !== null && typeof error === 'object') {
    if (reported.has(error)) return true;
    reported.add(error);
    return false;
  }
  // `throw 'texto'` cai aqui — guardamos uma janela curta por mensagem.
  const key = String(error);
  if (reportedFallback.includes(key)) return true;
  reportedFallback.push(key);
  if (reportedFallback.length > MAX_TRACKED) reportedFallback.shift();
  return false;
}

/**
 * Consulta (sem marcar) se este erro já saiu por `reportException`. Usado pelo
 * outro canal (`errorMonitoring`) para não mandar o mesmo erro duas vezes ao Sentry.
 */
export function foiReportado(error: unknown): boolean {
  if (error !== null && typeof error === 'object') return reported.has(error);
  return reportedFallback.includes(String(error));
}

/**
 * Reporta uma exceção ao monitoramento externo. Não lança: telemetria nunca
 * pode mascarar o erro original nem quebrar a tela de fallback.
 */
export function reportException(error: unknown, context: CrashContext): void {
  try {
    if (alreadyReported(error)) return;

    const exception = error instanceof Error ? error : new Error(String(error));

    Sentry.captureException(exception, {
      tags: { source: context.source },
      contexts: context.componentStack
        ? { react: { componentStack: context.componentStack } }
        : undefined,
      extra: context.extra,
    });
  } catch {
    // Monitoramento é best-effort.
  }
}
