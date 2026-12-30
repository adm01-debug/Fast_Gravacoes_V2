// Env validation must precede every other import — see envGuard.ts.
import "@/lib/envGuard";
import { createRoot } from "react-dom/client";
import { onCLS, onFID, onLCP, onTTFB, onINP } from "web-vitals";
import * as Sentry from "@sentry/react";
import App from "./App.tsx";
import "./index.css";
import { logger } from "./lib/logger";
import { supabase } from "./integrations/supabase/client";
import { reportException } from "./lib/crashReporting";

// Initialize i18n
import "./i18n";

// Import global providers
import { AccessibilityProvider } from "./components/accessibility/AccessibilityProvider";

// Sentry: initialize only when DSN is configured. Without init(),
// captureMessage/captureException são no-ops silenciosos.
const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const SENTRY_ENABLED = Boolean(SENTRY_DSN) && import.meta.env.PROD;

if (SENTRY_ENABLED) {
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: (import.meta.env.VITE_APP_ENV as string) || "production",
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0.1,
  });
}

// Etapa 210 — erros que escapam do React (evento de script, promise sem
// catch) não passavam por ErrorBoundary nenhum e morriam no console.
window.addEventListener('error', (event) => {
  reportException(event.error ?? event.message, {
    source: 'window-error',
    extra: { filename: event.filename, lineno: event.lineno, colno: event.colno },
  });
});

window.addEventListener('unhandledrejection', (event) => {
  reportException(event.reason, { source: 'unhandled-rejection' });
});

// Performance Monitoring (Web Vitals → Sentry apenas quando habilitado)
// Etapa 075 (UI-17) ? as metricas vitais so iam para o Sentry; o painel de
// telemetria mostrava numero fixo alegando ser amostra real. Grava no mesmo
// `telemetry_traces` que o painel ja le (service_name 'web-vitals').
const reportVital = ({ name, delta, id, value }: { name: string; delta: number; id: string; value: number }) => {
  void supabase
    .from("telemetry_traces")
    .insert({
      name: `web-vital:${name}`,
      duration_ms: value,
      service_name: "web-vitals",
      span_id: id,
      trace_id: id,
      attributes: { delta, id, vital: name },
    })
    .then(({ error }: { error: unknown }) => {
      if (error) logger.warn('Falha ao gravar metrica vital', { vital: name });
    });
  sendToSentry({ name, delta, id, value });
};

const sendToSentry = ({ name, delta, id, value }: { name: string; delta: number; id: string; value: number }) => {
  if (!SENTRY_ENABLED) return;
  Sentry.captureMessage(`Web Vital: ${name}`, {
    level: "info",
    extra: { delta, id, value },
    tags: { vital_name: name },
  });
};

onCLS(reportVital);
onFID(reportVital);
onLCP(reportVital);
onTTFB(reportVital);
onINP(reportVital);

// A política CSP em modo Report-Only é acompanhada no cliente até existir um
// endpoint de reports dedicado. Assim, uma violação não fica restrita ao
// console do navegador: ela é correlacionada à release no Sentry.
if (SENTRY_ENABLED) {
  window.addEventListener('securitypolicyviolation', (event) => {
    Sentry.captureMessage('CSP violation', {
      level: 'warning',
      tags: { directive: event.violatedDirective, disposition: event.disposition },
      extra: {
        blockedUri: event.blockedURI,
        effectiveDirective: event.effectiveDirective,
        originalPolicy: event.originalPolicy,
        sourceFile: event.sourceFile,
        lineNumber: event.lineNumber,
      },
    });
  });
}

// Register Service Worker for PWA / push notifications.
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
