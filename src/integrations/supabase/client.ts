// Arquivo mantido a mao (AT.69): NAO e gerado automaticamente. O `types.ts` ao
// lado e que e gerado pelo Supabase; as opcoes do client (storage, fetch de
// telemetria etc.) sao editadas aqui mesmo.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: sessionStorage,
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: async (url, options) => {
      const urlString = url.toString();
      const start = performance.now();
      try {
        const response = await fetch(url, options);
        const duration = performance.now() - start;
        const urlString = url.toString();

        // Capturar métricas de performance para telemetria interna.
        // IMPORTANT: never instrument the telemetry table itself. The logger
        // persists into `error_logs` via this same client; logging a slow/failed
        // `error_logs` write would re-trigger the logger → another write →
        // self-amplifying cascade. Skip telemetry endpoints entirely.
        const isTelemetry = urlString.includes('error_logs');
        // Real Supabase URLs are `/rest/v1/...` — 'postgrest' never appears (etapa 030).
        if (!isTelemetry && urlString.includes('/rest/v1/')) {
          const route = window.location.pathname;
          const method = options?.method || 'GET';

          // A.17.51: trilha `query_telemetry` — consulta lenta ou com erro vira
          // linha no painel de telemetria (a RLS só aceita escrita de servidor,
          // por isso o envio passa pela edge function dedicada).
          import('@/lib/queryTelemetry').then(({ deveRegistrarConsulta, enviarTelemetriaDeConsulta }) => {
            const registro = deveRegistrarConsulta({
              url: urlString,
              method,
              durationMs: duration,
              ok: response.ok,
              errorMessage: response.ok ? null : `HTTP ${response.status}`,
            });
            if (registro) void enviarTelemetriaDeConsulta(registro);
          });

          import('@/lib/logger').then(({ logger, redactUrl }) => {
            // Etapa 149: strip the query string at the source — filters carry
            // ids, e-mails and order numbers straight into `error_logs`.
            const safeUrl = redactUrl(urlString);
            if (!response.ok) {
              const errorData = {
                status: response.status,
                url: safeUrl,
                route,
                timestamp: new Date().toISOString()
              };

              if (response.status === 401 || response.status === 403) {
                logger.warn(`Acesso negado (${response.status}): ${safeUrl}`, errorData);
              } else {
                logger.error(`Falha na API Supabase (${response.status}): ${safeUrl}`, errorData);
              }
            } else if (duration > 1500) {
              logger.warn(`Query lenta detectada em ${route}: ${duration.toFixed(2)}ms`, {
                url: safeUrl,
                method,
                duration,
                route
              });
            }
          });
        }

        return response;
      } catch (error) {
        // Skip telemetry endpoints to avoid the logging-of-logging cascade.
        if (!url.toString().includes('error_logs')) {
          import('@/lib/logger').then(({ logger, redactUrl }) => {
            logger.critical(`Erro crítico de infraestrutura (Rede/Supabase): ${redactUrl(url.toString())}`, {
              error: error instanceof Error ? error.message : String(error),
              url: redactUrl(urlString)
            });
          });
        }
        throw error;
      }
    }
  }
});
