import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { AUTO_REFRESH_INTERVAL_MS, intervaloAuto } from '@/lib/queryConfig';
import { linhasMonitoramento, ROTULO_STATUS, type MetricaSaude, type PrevisaoAtiva } from '../lib/monitoramentoAtivo';

const CORES: Record<string, string> = {
  ok: 'text-success',
  atencao: 'text-warning',
  alerta: 'text-destructive',
  'sem-dados': 'text-muted-foreground',
};

interface MonitoramentoAtivoCardProps {
  machineId?: string;
}

/**
 * A.4.91: o cartao dizia "OK / OK / Nominal" fixos. Agora cada linha vem da
 * ultima previsao de IA da maquina e da ultima metrica de saude calculada.
 */
export function MonitoramentoAtivoCard({ machineId }: MonitoramentoAtivoCardProps) {
  const { data, isLoading } = useQuery({
    queryKey: ['monitoramento-ativo', machineId],
    enabled: Boolean(machineId),
    queryFn: async () => {
      const [previsao, metrica] = await Promise.all([
        supabase
          .from('machine_predictions')
          .select('risk_score, created_at')
          .eq('machine_id', machineId as string)
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('machine_health_metrics')
          .select('avg_time_between_failures, corrective_maintenance_count, oee_score, calculated_at')
          .eq('machine_id', machineId as string)
          .order('calculated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      return {
        previsao: (previsao.data ?? null) as PrevisaoAtiva | null,
        metrica: (metrica.data ?? null) as MetricaSaude | null,
      };
    },
    staleTime: 60_000,
    refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
  });

  const linhas = linhasMonitoramento(data?.previsao, data?.metrica);

  return (
    <Card className="glass-card">
      <CardContent className="pt-6">
        <h3 className="text-sm font-bold mb-2">Monitoramento Ativo</h3>
        <p className="text-xs text-muted-foreground mb-4">
          Previsão de IA e última métrica de saúde calculada para a máquina selecionada.
        </p>
        <div className="space-y-2">
          {linhas.map((linha) => (
            <div key={linha.chave} className="flex justify-between gap-2 text-xs">
              <span title={linha.detalhe}>{linha.rotulo}</span>
              {isLoading ? (
                <span className="text-muted-foreground">…</span>
              ) : (
                <span className={`text-right ${CORES[linha.status]}`} title={linha.detalhe}>
                  {ROTULO_STATUS[linha.status]}
                </span>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
