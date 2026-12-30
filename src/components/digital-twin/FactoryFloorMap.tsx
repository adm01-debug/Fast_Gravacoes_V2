import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { useTPM } from '@/features/maintenance/hooks/useTPM';
import { useSensorReadings, ultimaLeituraPorMaquina } from '@/features/maintenance/hooks/useSensorReadings';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { Activity, Zap, Thermometer, Layers, MousePointer2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { clickableProps } from '@/lib/a11y';
import { logger } from '@/lib/logger';

/**
 * Antes deste commit o mapa inventava `load`, `temp` e `efficiency` com
 * Math.random() a cada 3 s — numero falso passando por medicao, e igual para
 * toda maquina. Agora cada um dos tres vem de uma fonte real do sistema, e o
 * que nao tem medicao aparece como "—", nunca como numero:
 *
 *   - `temp`       -> temperatura da ultima linha de `maintenance_sensor_readings`
 *                     (migration 20261207290000, tabela viva em producao);
 *   - `efficiency` -> `oee_score` de `machine_health_metrics`, que o cron
 *                     `refresh-machine-health-metrics` recalcula todo dia;
 *   - `progress`   -> avanco da O.S. em producao (produced_quantity/quantity),
 *                     que ja vinha no mesmo SELECT de `jobs` desta tela. E o
 *                     que a barra sempre representou visualmente; o rotulo
 *                     deixou de dizer "Carga Nominal", que nada media.
 */
interface MachineLive {
  /** Avanco da O.S. em producao, em %; null quando nao da para calcular. */
  progress: number | null;
  /** Temperatura medida, em °C; null quando nao ha leitura. */
  temp: number | null;
  /** OEE calculado, em %; null quando nao ha metrica. */
  efficiency: number | null;
  isWorking: boolean;
}

interface JobRow {
  id: string;
  machine_id: string | null;
  quantity?: number | null;
  produced_quantity?: number | null;
  [key: string]: unknown;
}

interface MachineRow {
  id: string;
  name: string;
  code?: string;
  [key: string]: unknown;
}

export function FactoryFloorMap() {
  const { machines } = useTPM();
  const [activeJobs, setActiveJobs] = useState<Record<string, JobRow>>({});
  const [heatmapType, setHeatmapType] = useState<'none' | 'progress' | 'temp'>('none');
  const [selectedMachine, setSelectedMachine] = useState<string | null>(null);

  // Telemetria real: uma janela das leituras mais recentes da fabrica, da qual
  // se tira a ultima de cada maquina.
  const { data: readings = [] } = useSensorReadings({ limit: 200 });

  // OEE real por maquina: `refresh_machine_health_metrics` grava um retrato por
  // execucao, entao vale o mais recente de cada maquina.
  const { data: oeePorMaquina = {} } = useQuery({
    queryKey: ['factory-floor-oee'],
    staleTime: 60_000,
    queryFn: async (): Promise<Record<string, number | null>> => {
      const { data, error } = await supabase
        .from('machine_health_metrics')
        .select('machine_id, oee_score, calculated_at')
        .order('calculated_at', { ascending: false })
        .limit(500);
      // Propaga: "sem metrica" e "falhou a leitura" nao podem virar a mesma tela.
      if (error) throw error;
      const porMaquina: Record<string, number | null> = {};
      for (const linha of data ?? []) {
        if (linha.machine_id in porMaquina) continue; // ja veio o mais recente
        porMaquina[linha.machine_id] = linha.oee_score === null ? null : Number(linha.oee_score);
      }
      return porMaquina;
    },
  });

  // Fetch active jobs on mount and poll every 30 s so the map doesn't go stale
  // when operators start/finish jobs without a full page reload.
  useEffect(() => {
    let mounted = true;
    const fetchActiveJobs = async () => {
      try {
        const { data, error } = await supabase
          .from('jobs')
          .select('*, machines(id, name)')
          .eq('status', 'production');
        if (error) throw error;
        if (!mounted) return;

        const jobsByMachine: Record<string, JobRow> = {};
        data?.forEach((job: JobRow) => {
          if (job.machine_id) {
            jobsByMachine[job.machine_id] = job;
          }
        });
        setActiveJobs(jobsByMachine);
      } catch (err) {
        logger.error('Failed to fetch active jobs for factory floor map', err, 'FactoryFloorMap');
      }
    };

    fetchActiveJobs();
    const pollInterval = setInterval(fetchActiveJobs, 30_000);

    return () => {
      mounted = false;
      clearInterval(pollInterval);
    };
  }, [machines]);

  // Estado por maquina montado so com dado medido. Sem timer: nada aqui muda
  // sozinho a cada 3 s — o que muda e a consulta (jobs a cada 30 s, leituras e
  // OEE pelo staleTime do TanStack Query).
  const liveData = useMemo<Record<string, MachineLive>>(() => {
    const ultimaLeitura = ultimaLeituraPorMaquina(readings);
    const porMaquina: Record<string, MachineLive> = {};
    machines.forEach((m: MachineRow) => {
      const job = activeJobs[m.id];
      const quantidade = Number(job?.quantity ?? 0);
      const produzido = Number(job?.produced_quantity ?? 0);
      const leitura = ultimaLeitura[m.id];
      porMaquina[m.id] = {
        progress: job && quantidade > 0 ? Math.min(100, Math.round((produzido / quantidade) * 100)) : null,
        temp: leitura?.temperature === null || leitura?.temperature === undefined ? null : Number(leitura.temperature),
        efficiency: oeePorMaquina[m.id] ?? null,
        isWorking: !!job,
      };
    });
    return porMaquina;
  }, [machines, activeJobs, readings, oeePorMaquina]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between bg-black/40 border border-border/40 p-3 rounded-xl backdrop-blur-xl gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20">
            <Layers className="h-4 w-4 text-primary" />
            <span className="text-[10px] font-black uppercase tracking-widest">Modos de Visualização</span>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Switch id="heatmap-progress" checked={heatmapType === 'progress'} onCheckedChange={(val) => setHeatmapType(val ? 'progress' : 'none')} />
              <Label htmlFor="heatmap-progress" className="text-[11px] font-bold uppercase cursor-pointer">Avanço da O.S.</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="heatmap-temp" checked={heatmapType === 'temp'} onCheckedChange={(val) => setHeatmapType(val ? 'temp' : 'none')} />
              <Label htmlFor="heatmap-temp" className="text-[11px] font-bold uppercase cursor-pointer">Stress Térmico</Label>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="gap-2 bg-muted/30 text-muted-foreground border-muted-foreground/20 text-[11px] font-bold">
            AVANÇO: O.S. · TEMP: SENSOR · OEE: MÉTRICA DIÁRIA
          </Badge>
        </div>
      </div>

      <div className="relative w-full aspect-[2.2/1] bg-secondary/10 rounded-xl border border-border/50 overflow-hidden p-8 group/map shadow-inner">
        {/* Factory Grid Background */}
        <div className="absolute inset-0 opacity-10 pointer-events-none"
             style={{ backgroundImage: 'radial-gradient(circle, hsl(var(--primary)) 1px, transparent 1px)', backgroundSize: '30px 30px' }} />

        {/* Logistics Flow Animation */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-20">
          <div className="absolute top-1/2 left-0 w-full h-[2px] bg-primary animate-[shimmer_2s_infinite]" />
          <div className="absolute top-0 left-1/2 w-[2px] h-full bg-primary animate-[shimmer_3s_infinite]" />

          <div className="absolute top-[20%] left-0 w-2 h-2 bg-primary rounded-full animate-[ping_1.5s_infinite] shadow-glow-primary" style={{ left: '25%' }} />
          <div className="absolute top-[40%] left-0 w-2 h-2 bg-success rounded-full animate-[ping_2s_infinite] shadow-glow-success" style={{ left: '65%' }} />
          <div className="absolute top-[80%] left-0 w-2 h-2 bg-warning rounded-full animate-[ping_2.5s_infinite] shadow-[0_0_10px_rgba(245,158,11,0.5)]" style={{ left: '45%' }} />
        </div>

        {/* Walls/Areas */}
        <div className="absolute top-1/4 left-0 w-full h-0.5 bg-primary/20" />
        <div className="absolute top-0 left-1/3 w-0.5 h-full bg-primary/20" />

        <div className="absolute top-4 left-4 text-[10px] font-black uppercase text-primary/60 tracking-widest flex items-center gap-2">
          <div className="w-1 h-1 bg-primary rounded-full animate-pulse" />
          Área de Impressão (Serigrafia)
        </div>
        <div className="absolute top-4 left-[35%] text-[10px] font-black uppercase text-primary/60 tracking-widest flex items-center gap-2">
          <div className="w-1 h-1 bg-primary rounded-full animate-pulse" />
          Área de Acabamento
        </div>

        {/* Machines Placement */}
        <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6 h-full overflow-y-auto pr-2 custom-scrollbar">
          {machines.map((machine: MachineRow) => {
            const status = liveData[machine.id] || { progress: null, temp: null, efficiency: null, isWorking: false };
            const isWorking = status.isWorking;

            return (
              <div key={machine.id} className="relative group">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div
                        {...clickableProps(() => setSelectedMachine(selectedMachine === machine.id ? null : machine.id), { label: `Selecionar máquina ${machine.id}` })}
                        className={cn(
                          "w-full aspect-square rounded-lg border-2 flex flex-col items-center justify-center p-4 transition-all duration-500 cursor-pointer relative overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          isWorking ? "bg-primary/5 border-primary/40 shadow-glow-primary" : "bg-muted/20 border-border/30 grayscale opacity-70",
                          heatmapType === 'progress' && status.progress !== null && status.progress > 90 ? "bg-warning/20 border-warning/60 shadow-[0_0_20px_rgba(245,158,11,0.4)] scale-[1.02]" :
                          heatmapType === 'temp' && status.temp !== null && status.temp > 60 ? "bg-rose-500/20 border-rose-500/60 shadow-[0_0_20px_rgba(244,63,94,0.4)] scale-[1.02]" :
                          selectedMachine === machine.id ? "border-primary ring-2 ring-primary ring-offset-2 ring-offset-background scale-[1.05] z-50 bg-primary/10" : ""
                        )}>
                        {selectedMachine === machine.id && (
                          <div className="absolute top-1 right-1">
                            <MousePointer2 className="h-3 w-3 text-primary animate-bounce" />
                          </div>
                        )}
                        <Zap className={cn(
                          "h-6 w-6 mb-2 transition-transform",
                          isWorking ? "text-primary animate-pulse" : "text-muted-foreground"
                        )} />
                        <span className="text-[10px] font-black uppercase text-center truncate w-full">
                          {machine.name}
                        </span>
                        <Badge variant={isWorking ? "default" : "secondary"} className="mt-2 text-[10px] h-4 px-1">
                          {isWorking ? 'ATIVO' : 'IDLE'}
                        </Badge>

                        {/* A barra so aparece quando ha avanco medido da O.S.;
                            sem isso ela desenharia uma largura inventada. */}
                        {isWorking && status.progress !== null && (
                          <div className="mt-2 w-full space-y-1">
                            <div className="h-1 w-full bg-background/50 rounded-full overflow-hidden">
                              <div className={cn("h-full transition-all duration-1000", status.progress > 90 ? 'bg-warning' : 'bg-primary')}
                                   style={{ width: `${status.progress}%` }} />
                            </div>
                          </div>
                        )}
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      <div className="space-y-2 p-1 max-w-[200px]">
                        <p className="font-bold text-xs uppercase border-b pb-1 mb-1">{machine.name}</p>
                        {isWorking ? (
                          <div className="space-y-2">
                             <div className="p-1.5 rounded bg-primary/10 border border-primary/20">
                                <p className="text-[10px] font-black text-primary uppercase">OP em Andamento</p>
                                <p className="text-[10px] font-bold truncate">{String(activeJobs[machine.id]?.order_number ?? 'S/N')}</p>
                             </div>
                             <div className="flex items-center gap-4 text-[10px] font-bold">
                              <div className="flex items-center gap-1" title="OEE da última métrica calculada">
                                <Activity className="h-3 w-3 text-primary" />
                                {status.efficiency === null ? '—' : `${status.efficiency.toFixed(1)}%`}
                              </div>
                              <div className="flex items-center gap-1" title="Temperatura da última leitura de telemetria">
                                <Thermometer className="h-3 w-3 text-warning" />
                                {status.temp === null ? '—' : `${status.temp.toFixed(1)}°C`}
                              </div>
                            </div>
                            {status.progress !== null && (
                              <p className="text-[10px] text-muted-foreground">Avanço da O.S.: {status.progress}%</p>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <p className="text-[10px] italic text-muted-foreground">Equipamento em Standby</p>
                            <div className="flex items-center gap-4 text-[10px] font-bold">
                              <div className="flex items-center gap-1" title="OEE da última métrica calculada">
                                <Activity className="h-3 w-3 text-primary" />
                                {status.efficiency === null ? '—' : `${status.efficiency.toFixed(1)}%`}
                              </div>
                              <div className="flex items-center gap-1" title="Temperatura da última leitura de telemetria">
                                <Thermometer className="h-3 w-3 text-warning" />
                                {status.temp === null ? '—' : `${status.temp.toFixed(1)}°C`}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
