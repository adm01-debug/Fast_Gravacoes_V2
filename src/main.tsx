// Env validation must precede every other import — see envGuard.ts.
import "@/lib/envGuard";
import { createRoot } from "react-dom/client";
// A.23.17: FID foi descontinuado no lugar do INP (já medido abaixo). Manter
// onFID só produzia um evento inútil por sessão.
import { onCLS, onLCP, onTTFB, onINP } from "web-vitals";
import { initWebVitals } from "@/lib/webVitals";
import * as Sentry from "@sentry/react";
import App from "./App.tsx";
import "./index.css";
import { logger } from "./lib/logger";
import {
  assinaturaDoEvento,
  criarTetoPorSessao,
  limparEvento,
  limparSpan,
  limparTrilha,
  mascararValor,
  semQueryString,
} from "./lib/sentryPrivacidade";

// Initialize i18n
import "./i18n";
// A.18b.63: mensagens de validacao (zod) no mesmo idioma do produto.
import { configurarValidacaoEmPortugues } from "@/lib/zodPtBr";

configurarValidacaoEmPortugues();

// Import global providers
import { AccessibilityProvider } from "./components/accessibility/AccessibilityProvider";

// Sentry: initialize only when DSN is configured. Without init(),
// captureMessage/captureException são no-ops silenciosos.
const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const SENTRY_ENABLED = Boolean(SENTRY_DSN) && import.meta.env.PROD;

if (SENTRY_ENABLED) {
  const cabeNoTeto = criarTetoPorSessao();
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: (import.meta.env.VITE_APP_ENV as string) || "production",
    // AT.55: sem `release` o Sentry nao consegue dizer "esse erro e' da versao
    // que subiu hoje" nem casar o stacktrace com os fontes.
    release: __APP_RELEASE__,
    tracesSampleRate: 0.1,
    // Decisão do dono (25/12/2026): nenhuma informação de pessoa sai do
    // sistema. Sem gravação de tela.
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    integrations: [Sentry.browserTracingIntegration()],
    // GUARD: a partir do SDK 11 a coleta vem LIGADA por padrão (IP, cookies,
    // cabeçalhos, corpo e query string). Cada categoria é desligada às claras.
    dataCollection: {
      userInfo: false,
      cookies: false,
      // Só o navegador e o sistema de quem teve o erro (ajuda a reproduzir).
      httpHeaders: { allow: ["user-agent"] },
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    beforeBreadcrumb: limparTrilha,
    beforeSend(event) {
      const limpo = limparEvento(event);
      // Teto por aba: a cota de erros do plano é de todos os sistemas somados.
      return cabeNoTeto(assinaturaDoEvento(limpo)) ? limpo : null;
    },
    beforeSendSpan: limparSpan,
    beforeSendMetric(metric) {
      metric.attributes = mascararValor(metric.attributes) as typeof metric.attributes;
      return metric;
    },
    denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//, /^safari(-web)?-extension:\/\//],
  });
}

// Performance Monitoring (Web Vitals → Sentry apenas quando habilitado).
// Vai como métrica: como mensagem, gastaria a cota de erros.
const sendToSentry = ({ name, value }: { name: string; value: number }) => {
  if (!SENTRY_ENABLED) return;
  Sentry.metrics.distribution(`web_vital.${name}`, value, {
    unit: name === "CLS" ? "none" : "millisecond",
  });
};


// Grava as medições reais em telemetry_traces para o painel do admin
// (etapa 075). Sem isto o painel lê a tabela e não encontra nada.

initWebVitals();

onCLS(sendToSentry);
onLCP(sendToSentry);
onTTFB(sendToSentry);
onINP(sendToSentry);

// A política CSP em modo Report-Only é acompanhada no cliente até existir um
// endpoint de reports dedicado. Assim, uma violação não fica restrita ao
// console do navegador: ela é correlacionada à release no Sentry.
if (SENTRY_ENABLED) {
  window.addEventListener('securitypolicyviolation', (event) => {
    Sentry.captureMessage('CSP violation', {
      level: 'warning',
      tags: { directive: event.violatedDirective, disposition: event.disposition },
      extra: {
        blockedUri: semQueryString(event.blockedURI),
        effectiveDirective: event.effectiveDirective,
        originalPolicy: event.originalPolicy,
        sourceFile: semQueryString(event.sourceFile),
        lineNumber: event.lineNumber,
      },
    });
  });
}

// Register Service Worker for PWA / push notifications.
// Etapa 210 (OBS-01): tratador global — erros fora de componente React
// (promise rejeitada, callback, listener) nao passam por nenhum limite.
// `captureException` descarta a repeticao do mesmo erro dentro de 10 s, entao o
// mesmo defeito que derruba um limite e sobe ao tratador sai uma vez so.
const reportToMonitoring = (error: unknown) => {
  import('@/lib/errorMonitoring').then(({ captureException }) => {
    captureException(error, { boundary: 'window' });
  });
};
window.addEventListener('unhandledrejection', (event) => reportToMonitoring(event.reason));
window.addEventListener('error', (event) => reportToMonitoring(event.error ?? event.message));
// The hooks in features/notifications/* aguardam `navigator.serviceWorker.ready`,
// portanto sem registro elas ficariam esperando indefinidamente.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch((err) => {
        logger.warn('Service Worker registration failed', err, 'sw');
      });
  });
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <AccessibilityProvider>
    <App />
  </AccessibilityProvider>
);
