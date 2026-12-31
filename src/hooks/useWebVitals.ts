import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { summarizeWebVitals, WEB_VITALS } from '@/lib/telemetrySummary';

export interface WebVitalsPeriod {
  from: string;
  to: string;
  /** Identifica o período na tela; `from`/`to` mudam a cada render. */
  periodKey: string;
}

export function useWebVitals({ from, to, periodKey }: WebVitalsPeriod) {
  return useQuery({
    queryKey: ['web-vitals-average', periodKey],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('telemetry_traces')
        .select('name, duration_ms')
        .in('name', WEB_VITALS.map((v) => `web-vital:${v}`))
        .gte('created_at', from)
        .lte('created_at', to)
        .order('created_at', { ascending: false })
        .limit(1000);

      if (error) {
        logger.error('Falha ao buscar Web Vitals', error, 'AdminTelemetria');
        throw error;
      }
      return summarizeWebVitals(data ?? []);
    },
  });
}
