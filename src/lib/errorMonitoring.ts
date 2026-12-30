import { logger } from "./logger";
import { foiReportado } from "./crashReporting";

/**
 * Ponte unica entre o aplicativo e o monitoramento externo (Sentry).
 *
 * Etapa 210 (OBS-01): a biblioteca estava inicializada em `main.tsx`, mas
 * nenhum ponto do app chamava o envio — nenhuma excecao saia do navegador.
 * O Sentry e' importado dinamicamente porque sem `VITE_SENTRY_DSN` ele nao
 * tem o que fazer: assim o pacote nao entra no carregamento inicial, e este
 * modulo continua puro sob teste, sem depender do SDK.
 *
 * Privacidade: vai so o erro, o tipo, a mensagem (que `logger` ja limpa) e o
 * trecho de componente. Nao vai conteudo de formulario, e-mail nem id de pessoa;
 * a URL vai sem query string nem hash (nunca ha token de sessao no caminho).
 */

export interface ErrorContext {
  /** De onde o erro veio: `GlobalErrorBoundary`, `AuthErrorBoundary`, `window`. */
  boundary: string;
  componentStack?: string | null;
}

export type CaptureException = (error: unknown, context: ErrorContext) => void;

let forwarder: CaptureException | null = null;
/** `false` = ainda nao decidido; `true` = SDK carregando / carregado; evita pedir o modulo a cada erro. */
let sdkRequested = false;

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (typeof error === "string") return new Error(error);
  // Objeto qualquer pode carregar o registro inteiro: so codigo e mensagem saem.
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  const texto = [code, message].filter((v) => typeof v === "string" && v).join(" ");
  return new Error(texto || "Erro desconhecido (sem codigo nem mensagem)");
}

function normalizePath(path: string): string {
  if (!path) return "";
  try {
    const parsed = new URL(path, "http://local.invalid");
    return parsed.pathname;
  } catch {
    return path.split(/[?#]/)[0] ?? "";
  }
}

/** Chave usada para nao mandar o mesmo erro duas vezes (limite + tratador global). */
export function errorFingerprint(error: unknown, boundary: string): string {
  const err = toError(error);
  return `${boundary}|${err.name}|${(err.message || "").slice(0, 160)}`;
}

const recentlySent = new Map<string, number>();
const DUPLICATE_WINDOW_MS = 10_000;

function alreadySent(fingerprint: string): boolean {
  const now = Date.now();
  for (const [key, at] of recentlySent) {
    if (now - at > DUPLICATE_WINDOW_MS) recentlySent.delete(key);
  }
  const last = recentlySent.get(fingerprint);
  if (last !== undefined && now - last <= DUPLICATE_WINDOW_MS) return true;
  recentlySent.set(fingerprint, now);
  return false;
}

/** Usado pelos testes: instala um destino sintetico em vez do Sentry. */
export function __setErrorForwarderForTests(forwarderOverride: CaptureException | null): void {
  forwarder = forwarderOverride;
  sdkRequested = forwarderOverride !== null;
}

/** Zera a janela de duplicidade e o SDK entre casos de teste. */
export function __resetErrorMonitoringForTests(): void {
  forwarder = null;
  sdkRequested = false;
  recentlySent.clear();
}

async function loadSentry(): Promise<void> {
  if (forwarder || sdkRequested) return;
  sdkRequested = true;
  if (!import.meta.env.VITE_SENTRY_DSN || !import.meta.env.PROD) return;
  try {
    const Sentry = await import("@sentry/react");
    forwarder = (error, context) => {
      Sentry.captureException(toError(error), {
        tags: { boundary: context.boundary },
        extra: context.componentStack ? { componentStack: context.componentStack } : undefined,
      });
    };
  } catch (loadError) {
    // Sem SDK nao ha monitoramento externo, mas o registro interno continua.
    logger.warn("Falha ao carregar o SDK de monitoramento", loadError, "errorMonitoring");
  }
}

export function captureException(error: unknown, context: ErrorContext): void {
  const fingerprint = errorFingerprint(error, context.boundary);
  // O mesmo erro atravessa o limite da interface e o tratador global: envia uma vez.
  if (alreadySent(fingerprint)) return;
  // O limite de erro também passa por `reportException` (crashReporting): o mesmo
  // objeto de erro não vai duas vezes ao Sentry por canais diferentes.
  if (foiReportado(error)) return;

  if (!forwarder) void loadSentry();

  forwarder?.(error, context);

  // Contexto util para o proximo diagnostico, sem esperar o servico externo.
  logger.debug("Excecao capturada para monitoramento", {
    boundary: context.boundary,
    path: normalizePath(window.location.pathname),
    hasComponentStack: Boolean(context.componentStack),
  }, "errorMonitoring");
}