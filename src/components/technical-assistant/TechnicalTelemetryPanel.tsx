import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from '@/lib/recharts';
import { Activity, Thermometer, Gauge, AlertTriangle, Cpu, Database, Network } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { clickableProps } from '@/lib/a11y';
import { Link } from 'react-router-dom';
import { useSensorReadings, ROTULO_ORIGEM } from '@/features/maintenance/hooks/useSensorReadings';

/**
 * Antes este painel desenhava Math.random() a cada 3 s (temp, pressao,
 * velocidade, eficiencia) atras de um selo "DADOS SIMULADOS". Selo nao
 * conserta numero falso passando por medicao: agora o painel le as leituras
 * reais de `maintenance_sensor_readings` (migration 20261207290000, tabela
 * viva em producao) e, quando nao ha leitura, diz isso sem mostrar numero.
 *
 * Esta tela nao tem maquina selecionada (e o painel lateral do assistente
 * tecnico), entao ela mostra as ultimas leituras da fabrica, com o nome da
 * maquina e a origem de cada uma.
 */
type Metrica = 'temperature' | 'vibration' | 'power_w';

const COR: Record<Metrica, string> = {
  temperature: '#f97316',
  vibration: '#3b82f6',
  power_w: '#8b5cf6',
};

const formatarHora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function TechnicalTelemetryPanel() {
  const [activeMetric, setActiveMetric] = useState<Metrica>('temperature');
  const { data: readings = [], isLoading, isError, error } = useSensorReadings({ limit: 20 });

  const ultima = readings.length > 0 ? readings[readings.length - 1] : null;
  const serie = readings.map((r) => ({
    time: formatarHora(r.recorded_at),
    temperature: r.temperature,
    vibration: r.vibration,
    power_w: r.power_w,
  }));

  const valor = (v: number | null | undefined, casas: number, unidade: string) =>
    v === null || v === undefined ? '—' : `${Number(v).toFixed(casas)}${unidade}`;

  return (
    <Card className="h-full border-l rounded-none border-y-0 border-r-0 glass-card bg-background/30 backdrop-blur-xl flex flex-col">
      <CardHeader className="py-4 border-b border-border/50 shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-black uppercase tracking-tighter flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Telemetria Industrial
          </CardTitle>
          <Badge
            variant="outline"
            className={cn(
              'text-[8px]',
              ultima
                ? 'bg-success/10 text-success border-success/20'
                : 'bg-muted/30 text-muted-foreground border-muted-foreground/20'
            )}
          >
            {ultima ? (ROTULO_ORIGEM[ultima.source] ?? ultima.source) : 'SEM LEITURA'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 flex-1 overflow-y-auto space-y-6 custom-scrollbar">
        {isError ? (
          <p className="text-[10px] text-destructive">
            Não foi possível ler a telemetria
            {error instanceof Error && error.message ? `: ${error.message}` : '.'}
          </p>
        ) : isLoading ? (
          <p className="text-[10px] text-muted-foreground">Carregando leituras…</p>
        ) : !ultima ? (
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-foreground">Nenhuma leitura de telemetria registrada</p>
            <p className="text-[9px] text-muted-foreground leading-relaxed">
              Os números aparecem aqui quando houver linha em <code>maintenance_sensor_readings</code> —
              leitura de sensor ou anotada pelo operador na manutenção. Até lá este painel não mostra
              valor nenhum.
            </p>
          </div>
        ) : (
          <>
            {/* KPIs da ultima leitura */}
            <div className="grid grid-cols-2 gap-2">
              <div
                {...clickableProps(() => setActiveMetric('temperature'), { label: 'Selecionar métrica temperatura' })}
                className={cn(
                  'p-3 rounded-xl border transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  activeMetric === 'temperature'
                    ? 'bg-orange-500/10 border-orange-500/50 shadow-lg shadow-orange-500/10'
                    : 'bg-muted/30 border-border/50 hover:bg-muted/50'
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <Thermometer className={cn('h-3 w-3', activeMetric === 'temperature' ? 'text-orange-500' : 'text-muted-foreground')} />
                </div>
                <p className="text-[9px] font-bold uppercase text-muted-foreground group-hover:text-foreground transition-colors">Temp</p>
                <p className="text-lg font-black tracking-tight">{valor(ultima.temperature, 1, '°C')}</p>
              </div>

              <div
                {...clickableProps(() => setActiveMetric('vibration'), { label: 'Selecionar métrica vibração' })}
                className={cn(
                  'p-3 rounded-xl border transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  activeMetric === 'vibration'
                    ? 'bg-blue-500/10 border-blue-500/50 shadow-lg shadow-blue-500/10'
                    : 'bg-muted/30 border-border/50 hover:bg-muted/50'
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <Gauge className={cn('h-3 w-3', activeMetric === 'vibration' ? 'text-blue-500' : 'text-muted-foreground')} />
                </div>
                <p className="text-[9px] font-bold uppercase text-muted-foreground group-hover:text-foreground transition-colors">Vibração</p>
                <p className="text-lg font-black tracking-tight">{valor(ultima.vibration, 2, ' mm/s')}</p>
              </div>
            </div>

            {/* Serie das ultimas leituras */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                  Últimas {readings.length} leituras
                </span>
              </div>

              <div className="h-48 w-full p-2 rounded-2xl bg-black/20 border border-white/5 shadow-inner">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={serie}>
                    <defs>
                      <linearGradient id="colorMetric" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={COR[activeMetric]} stopOpacity={0.3}/>
                        <stop offset="95%" stopColor={COR[activeMetric]} stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff05" />
                    <XAxis dataKey="time" hide />
                    <YAxis hide domain={['dataMin - 5', 'dataMax + 5']} />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '10px', backdropFilter: 'blur(8px)' }}
                      itemStyle={{ color: '#fff' }}
                      labelStyle={{ color: '#888', marginBottom: '4px' }}
                    />
                    <Area
                      type="monotone"
                      dataKey={activeMetric}
                      stroke={COR[activeMetric]}
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorMetric)"
                      connectNulls
                      animationDuration={1000}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* De onde veio a ultima leitura — tudo lido da propria linha */}
            <div className="grid grid-cols-1 gap-2">
              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border/30">
                <div className="flex items-center gap-2">
                  <Cpu className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-[10px] font-black uppercase tracking-tighter">Máquina</span>
                </div>
                <span className="text-[10px] font-black text-primary truncate max-w-[55%] text-right">
                  {ultima.machines?.name ?? '—'}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border/30">
                <div className="flex items-center gap-2">
                  <Network className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-[10px] font-black uppercase tracking-tighter">Sensor</span>
                </div>
                <span className="text-[10px] font-black">{ultima.sensor_id ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border/30">
                <div className="flex items-center gap-2">
                  <Database className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-[10px] font-black uppercase tracking-tighter">Registrada</span>
                </div>
                <span className="text-[10px] font-black">
                  {new Date(ultima.recorded_at).toLocaleString('pt-BR')}
                </span>
              </div>
            </div>

            {/* Observacao gravada na leitura; sem observacao, nada e exibido —
                o alerta de manutencao que ficava aqui era texto fixo inventado. */}
            {ultima.notes && (
              <div className="p-3 rounded-xl bg-orange-500/5 border border-orange-500/20 flex gap-3 items-start">
                <AlertTriangle className="h-4 w-4 text-orange-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase text-orange-500">Observação da leitura</p>
                  <p className="text-[9px] text-muted-foreground leading-relaxed">{ultima.notes}</p>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>

      <div className="p-4 border-t border-border/50 bg-muted/20 shrink-0">
        {/* Etapa 084: o botao nao tinha acao. Os logs completos existem em
            /admin/telemetria, entao ele passa a ser o link para la. */}
        <Button asChild variant="outline" size="sm" className="w-full text-[9px] font-black uppercase tracking-widest h-8 border-primary/20 hover:bg-primary/10">
          <Link to="/admin/telemetria">Visualizar Logs Completos</Link>
        </Button>
      </div>
    </Card>
  );
}
