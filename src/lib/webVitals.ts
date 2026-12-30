import { onCLS, onFID, onINP, onLCP, onTTFB } from 'web-vitals';
import { supabase } from '@/integrations/supabase/client';

type VitalMetric = { name: string; value: number; id: string; delta: number; rating?: string };

/**
 * Grava os Web Vitals medidos no navegador do usuário em `telemetry_traces`,
 * que é a mesma tabela lida pelo painel de telemetria do admin. Sem isso o
 * painel só tinha valores de exemplo.
 */
async function persistVital(metric: VitalMetric) {
  try {
    await supabase.from('telemetry_traces').insert({
      name: `web-vital:${metric.name}`,
      duration_ms: metric.value,
      service_name: 'frontend',
      span_id: crypto.randomUUID().slice(0, 8),
      trace_id: crypto.randomUUID(),
      attributes: {
        type: 'web-vital',
        rating: metric.rating ?? null,
        delta: metric.delta,
        metricId: metric.id,
        url: window.location.pathname,
      },
    });
  } catch {
    // Telemetria nunca pode quebrar a navegação do usuário.
  }
}

const report = (metric: VitalMetric) => {
  void persistVital(metric);
};

export function initWebVitals() {
  onLCP(report);
  onINP(report);
  onFID(report);
  onCLS(report);
  onTTFB(report);
}
