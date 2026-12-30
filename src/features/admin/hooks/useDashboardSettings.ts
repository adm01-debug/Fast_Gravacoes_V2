import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export function useDashboardSettings() {
  const { data: thresholds } = useQuery({
    queryKey: ['oee-thresholds'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('business_config')
        .select('*')
        .ilike('key', '%threshold%');
      
      if (error) throw error;
      
      // `kpi_thresholds` é um único JSON com várias metas (oee_target,
      // quality_target, industry_benchmark...), não uma chave por meta — o
      // `Number(item.value)` de um objeto devolvia NaN e a tela de OEE nunca
      // conseguia usar a meta salva em /executive.
      const map: Record<string, string | number> = {};
      data?.forEach(item => {
        const valor = item.value as unknown;
        if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
          Object.entries(valor as Record<string, unknown>).forEach(([k, v]) => {
            if (typeof v === 'number' || typeof v === 'string') map[k] = v;
          });
          return;
        }
        map[item.key] = Number(valor);
      });
      return map;
    },
    staleTime: 5 * 60 * 1000,
  });

  return { thresholds };
}
