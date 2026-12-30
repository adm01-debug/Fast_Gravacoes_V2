import { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTPM } from '@/features/maintenance/hooks/useTPM';
import { numeroOuNulo, useRegistrarLeitura, useTelemetriaMaquinas, type LeituraTelemetria } from '@/features/maintenance/hooks/useTelemetriaMaquinas';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { Activity, Zap, Thermometer, Layers, MousePointer2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { clickableProps } from '@/lib/a11y';
import { progressoDaOp, type JobRow } from '@/components/digital-twin/progressoDaOp';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';

interface MachineRow {
  id: string;
  name: string;
  code?: string;
  [key: string]: unknown;
}

const NOME_DA_FONTE: Record<LeituraTelemetria['fonte'], string> = {
  manual: 'digitada pelo operador',
  sensor: 'sensor',
  simulado: 'simulação',
};

export function FactoryFloorMap() {
  const { machines } = useTPM();
  const { leituras } = useTelemetriaMaquinas();
  const registrarLeitura = useRegistrarLeitura();
  const [temperaturaDigitada, setTemperaturaDigitada] = useState('');
  const [vibracaoDigitada, setVibracaoDigitada] = useState('');
  const [potenciaDigitada, setPotenciaDigitada] = useState('');
  const [activeJobs, setActiveJobs] = useState<Record<string, JobRow>>({});
  const [heatmapType, setHeatmapType] = useState<'none' | 'progresso' | 'temp'>('none');
  const [selectedMachine, setSelectedMachine] = useState<string | null>(null);

  // Poll every 30 s so the map doesn't go stale when operators start/finish jobs
  // without a full page reload.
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

  const maquinaSelecionada = selectedMachine ? machines.find((m: MachineRow) => m.id === selectedMachine) : undefined;

  const camposValidos = [temperaturaDigitada, vibracaoDigitada, potenciaDigitada].every(
    (valor) => valor.trim() === '' || Number.isFinite(Number(valor)),
  );
  const temAlgumaLeitura = [temperaturaDigitada, vibracaoDigitada, potenciaDigitada].some((valor) => valor.trim() !== '');
  const podeSalvarLeitura = !!maquinaSelecionada && temAlgumaLeitura && camposValidos && !registrarLeitura.isPending;

  const salvarLeitura = () => {
    if (!maquinaSelecionada) return;
    registrarLeitura.mutate(
      {
        machineId: maquinaSelecionada.id,
        temperature: numeroOuNulo(temperaturaDigitada),
        vibration: numeroOuNulo(vibracaoDigitada),
        powerW: numeroOuNulo(potenciaDigitada),
      },
      {
        onSuccess: () => {
          toast.success('Leitura de telemetria registrada.');
          setTemperaturaDigitada('');
          setVibracaoDigitada('');
          setPotenciaDigitada('');
        },
        onError: () => toast.error('Não foi possível registrar a leitura de telemetria.'),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between bg-black/40 border border-border/40 p-3 rounded-xl backdrop-blur-xl gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20">
            <Layers className="h-4 w-4 text-primary" />
            <span className="text-[11px] font-black uppercase tracking-widest">Modos de Visualização</span>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Switch id="heatmap-load" checked={heatmapType === 'progresso'} onCheckedChange={(val) => setHeatmapType(val ? 'progresso' : 'none')} />
              <Label htmlFor="heatmap-load" className="text-[11px] font-bold uppercase cursor-pointer">Progresso da OP</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="heatmap-temp" checked={heatmapType === 'temp'} onCheckedChange={(val) => setHeatmapType(val ? 'temp' : 'none')} />
              <Label htmlFor="heatmap-temp" className="text-[11px] font-bold uppercase cursor-pointer">Stress Térmico</Label>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="gap-2 bg-muted/30 text-muted-foreground border-muted-foreground/20 text-[11px] font-bold">
            TEMPERATURA: ÚLTIMA LEITURA DE TELEMETRIA REGISTRADA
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

        <div className="absolute top-4 left-4 text-[11px] font-black uppercase text-primary/60 tracking-widest flex items-center gap-2">
          <div className="w-1 h-1 bg-primary rounded-full animate-pulse" />
          Área de Impressão (Serigrafia)
        </div>
        <div className="absolute top-4 left-[35%] text-[11px] font-black uppercase text-primary/60 tracking-widest flex items-center gap-2">
          <div className="w-1 h-1 bg-primary rounded-full animate-pulse" />
          Área de Acabamento
        </div>

        {/* Machines Placement */}
        <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6 h-full overflow-y-auto pr-2 custom-scrollbar">
          {machines.map((machine: MachineRow) => {
            const job = activeJobs[machine.id];
            const leitura = leituras[machine.id];
            const isWorking = !!job;
            const progresso = progressoDaOp(job);
            const temperatura = leitura?.temperature ?? null;
            const temperaturaAlta = temperatura !== null && temperatura > 60;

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
                          heatmapType === 'progresso' && isWorking && progresso !== null && progresso >= 90 ? "bg-primary/20 border-primary/60 scale-[1.02]" :
                          heatmapType === 'temp' && temperaturaAlta ? "bg-rose-500/20 border-rose-500/60 shadow-[0_0_20px_rgba(244,63,94,0.4)] scale-[1.02]" :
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
                        <span className="text-[11px] font-black uppercase text-center truncate w-full">
                          {machine.name}
                        </span>
                        <Badge variant={isWorking ? "default" : "secondary"} className="mt-2 text-[11px] h-3 px-1">
                          {isWorking ? 'ATIVO' : 'IDLE'}
                        </Badge>

                        {isWorking && (
                          <div className="mt-2 w-full space-y-1">
                            <div className="h-1 w-full bg-background/50 rounded-full overflow-hidden">
                              <div className="h-full transition-all duration-1000 bg-primary"
                                   style={{ width: `${progresso ?? 0}%` }} />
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
                                <p className="text-[11px] font-black text-primary uppercase">OP em Andamento</p>
                                <p className="text-[11px] font-bold truncate">{String(job?.order_number ?? 'S/N')}</p>
                                <p className="text-[11px] font-bold text-muted-foreground">
                                  {progresso === null
                                    ? 'Meta de peças não informada'
                                    : `${Math.round(progresso)}% de ${String(job?.quantity ?? 0)} peças`}
                                </p>
                             </div>
                             <div className="flex items-center gap-4 text-[11px] font-bold">
                              <div className="flex items-center gap-1">
                                <Activity className="h-3 w-3 text-primary" /> {String(job?.produced_quantity ?? 0)} peças
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] italic text-muted-foreground">Equipamento em Standby</p>
                        )}
                        {leitura ? (
                          <div className="pt-1 border-t border-border/40 space-y-1">
                            <p className="text-[11px] font-black uppercase text-muted-foreground">
                              Última leitura · {NOME_DA_FONTE[leitura.fonte]}
                            </p>
                            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                              <span className="flex items-center gap-1">
                                <Thermometer className="h-3 w-3 text-warning" />
                                {temperatura === null ? 'temperatura não medida' : `${temperatura} °C`}
                              </span>
                              {leitura.vibration !== null && (
                                <span className="flex items-center gap-1">
                                  <Activity className="h-3 w-3 text-primary" /> {leitura.vibration} mm/s
                                </span>
                              )}
                              {leitura.powerW !== null && (
                                <span className="flex items-center gap-1">
                                  <Zap className="h-3 w-3 text-primary" /> {leitura.powerW} W
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              {new Date(leitura.registradaEm).toLocaleString('pt-BR')}
                            </p>
                            {leitura.fonte === 'simulado' && (
                              <Badge variant="outline" className="text-[11px] h-4 border-warning/30 text-warning bg-warning/5">
                                SIMULADO
                              </Badge>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] italic text-muted-foreground border-t border-border/40 pt-1">
                            Sem leitura de telemetria registrada
                          </p>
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

      {maquinaSelecionada && (
        <div className="rounded-xl border border-border/40 bg-black/40 backdrop-blur-xl p-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-black uppercase tracking-widest">
              Registrar leitura · {maquinaSelecionada.name}
            </span>
            <Button
              type="button"
              size="sm"
              className="h-7 text-[11px] font-black uppercase tracking-widest"
              disabled={!podeSalvarLeitura}
              onClick={salvarLeitura}
            >
              {registrarLeitura.isPending ? 'Salvando...' : 'Registrar leitura'}
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="space-y-1">
              <Label htmlFor="leitura-temperatura" className="text-[11px] font-bold uppercase">Temperatura (°C)</Label>
              <Input
                id="leitura-temperatura"
                inputMode="decimal"
                value={temperaturaDigitada}
                onChange={(e) => setTemperaturaDigitada(e.target.value)}
                placeholder="ex.: 62.5"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="leitura-vibracao" className="text-[11px] font-bold uppercase">Vibração (mm/s)</Label>
              <Input
                id="leitura-vibracao"
                inputMode="decimal"
                value={vibracaoDigitada}
                onChange={(e) => setVibracaoDigitada(e.target.value)}
                placeholder="ex.: 1.8"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="leitura-potencia" className="text-[11px] font-bold uppercase">Potência (W)</Label>
              <Input
                id="leitura-potencia"
                inputMode="decimal"
                value={potenciaDigitada}
                onChange={(e) => setPotenciaDigitada(e.target.value)}
                placeholder="ex.: 1450"
                className="h-8 text-xs"
              />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            A leitura é gravada como origem <strong>manual</strong> (digitada pelo operador) e passa a ser a temperatura exibida no mapa.
          </p>
        </div>
      )}
    </div>
  );
}
