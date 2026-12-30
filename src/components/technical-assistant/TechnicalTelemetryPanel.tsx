import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from '@/lib/recharts';
import { Activity, Thermometer, Gauge, TrendingUp, AlertTriangle, CheckCircle2, Cpu, Bell, CalendarClock, Wrench, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { clickableProps } from '@/lib/a11y';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useSaudeManutencao } from '@/features/maintenance/hooks/useSaudeManutencao';

const generateMockData = () => {
  return Array.from({ length: 20 }, (_, i) => ({
    time: `${10 + Math.floor(i / 12)}:${(i * 5) % 60}`,
    temp: 180 + Math.random() * 10,
    pressure: 5.0 + Math.random() * 0.8,
    speed: 40 + Math.random() * 15,
    efficiency: 90 + Math.random() * 8,
  }));
};

function dataLegivel(iso: string | null): string {
  if (!iso) return 'sem registro';
  try {
    return format(parseISO(iso), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return 'sem registro';
  }
}

export function TechnicalTelemetryPanel() {
  const [data, setData] = useState(generateMockData());
  const [activeMetric, setActiveMetric] = useState<'temp' | 'pressure' | 'efficiency'>('temp');
  const saude = useSaudeManutencao();

  useEffect(() => {
    const interval = setInterval(() => {
      setData(prev => {
        const newData = [...prev.slice(1), {
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          temp: 180 + Math.random() * 10,
          pressure: 5.0 + Math.random() * 0.8,
          speed: 40 + Math.random() * 15,
          efficiency: 90 + Math.random() * 8,
        }];
        return newData;
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const alerta = saude.falhou
    ? {
        tom: 'atencao' as const,
        titulo: 'Manutenções indisponíveis',
        texto: 'Não foi possível ler as manutenções agora. Verifique o TPM.',
      }
    : saude.alertasCriticos > 0
      ? {
          tom: 'critico' as const,
          titulo: `${saude.alertasCriticos} alerta(s) crítico(s) sem tratamento`,
          texto: 'Resolva no TPM antes de liberar a máquina para produção.',
        }
      : saude.preventivasAtrasadas > 0
        ? {
            tom: 'atencao' as const,
            titulo: `${saude.preventivasAtrasadas} preventiva(s) atrasada(s)`,
            texto: 'Reprograme o plano no TPM para não perder a garantia do equipamento.',
          }
        : {
            tom: 'ok' as const,
            titulo: 'Nenhum alerta aberto',
            texto: 'Preventivas em dia segundo o plano de manutenção.',
          };

  return (
    <Card className="h-full border-l rounded-none border-y-0 border-r-0 glass-card bg-background/30 backdrop-blur-xl flex flex-col">
      <CardHeader className="py-4 border-b border-border/50 shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-black uppercase tracking-tighter flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Telemetria Industrial (Demonstração)
          </CardTitle>
          <Badge variant="outline" className="text-[11px] bg-muted/30 text-muted-foreground border-muted-foreground/20">
            DADOS SIMULADOS
          </Badge>
        </div>
      </CardHeader>
      
      <CardContent className="p-4 flex-1 overflow-y-auto space-y-6 custom-scrollbar">
        {/* Core KPIs Grid */}
        <div className="grid grid-cols-2 gap-2">
          <div
            {...clickableProps(() => setActiveMetric('temp'), { label: 'Selecionar métrica temperatura' })}
            className={cn(
              "p-3 rounded-xl border transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              activeMetric === 'temp' ? "bg-orange-500/10 border-orange-500/50 shadow-lg shadow-orange-500/10" : "bg-muted/30 border-border/50 hover:bg-muted/50"
            )}
          >
            <div className="flex items-center justify-between mb-1">
              <Thermometer className={cn("h-3 w-3", activeMetric === 'temp' ? "text-orange-500" : "text-muted-foreground")} />
              <TrendingUp className="h-2.5 w-2.5 text-success" />
            </div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground group-hover:text-foreground transition-colors">Temp</p>
            <p className="text-lg font-black tracking-tight">{data[data.length - 1].temp.toFixed(1)}°C</p>
          </div>

          <div
            {...clickableProps(() => setActiveMetric('pressure'), { label: 'Selecionar métrica pressão' })}
            className={cn(
              "p-3 rounded-xl border transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              activeMetric === 'pressure' ? "bg-blue-500/10 border-blue-500/50 shadow-lg shadow-blue-500/10" : "bg-muted/30 border-border/50 hover:bg-muted/50"
            )}
          >
            <div className="flex items-center justify-between mb-1">
              <Gauge className={cn("h-3 w-3", activeMetric === 'pressure' ? "text-blue-500" : "text-muted-foreground")} />
              <CheckCircle2 className="h-2.5 w-2.5 text-success" />
            </div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground group-hover:text-foreground transition-colors">Pressão</p>
            <p className="text-lg font-black tracking-tight">{data[data.length - 1].pressure.toFixed(2)} bar</p>
          </div>
        </div>

        {/* Main Dynamic Chart */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-muted-foreground tracking-widest">Monitoramento SPC</span>
            <div className="flex gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
              <div className="w-1.5 h-1.5 rounded-full bg-primary" />
            </div>
          </div>
          
          <div className="h-48 w-full p-2 rounded-2xl bg-black/20 border border-white/5 shadow-inner">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data}>
                <defs>
                  <linearGradient id="colorMetric" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={activeMetric === 'temp' ? "#f97316" : activeMetric === 'pressure' ? "#3b82f6" : "#8b5cf6"} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={activeMetric === 'temp' ? "#f97316" : activeMetric === 'pressure' ? "#3b82f6" : "#8b5cf6"} stopOpacity={0}/>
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
                  stroke={activeMetric === 'temp' ? "#f97316" : activeMetric === 'pressure' ? "#3b82f6" : "#8b5cf6"} 
                  strokeWidth={3} 
                  fillOpacity={1} 
                  fill="url(#colorMetric)"
                  animationDuration={1000}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* System Health Status */}
        <div className="space-y-3">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-primary/10 to-transparent border border-primary/20">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 rounded-lg bg-primary/20">
                <Cpu className="h-4 w-4 text-primary" />
              </div>
              <div>
                <p className="text-[11px] font-black uppercase text-primary">Status do Processador</p>
                <p className="text-[11px] text-muted-foreground">Otimização AI Ativa</p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-bold uppercase">
                <span>Carga de Trabalho</span>
                <span>{data[data.length-1].efficiency.toFixed(1)}%</span>
              </div>
              <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                <motion.div 
                  className="h-full bg-primary"
                  initial={{ width: 0 }}
                  animate={{ width: `${data[data.length-1].efficiency}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>
          </div>

          {/* Saúde da manutenção: números reais de maintenance_alerts/schedules/records */}
          <div className="grid grid-cols-1 gap-2">
            <div className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border/30">
              <div className="flex items-center gap-2">
                <Bell className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-[11px] font-black uppercase tracking-tighter">Alertas abertos</span>
              </div>
              <span className={cn("text-[11px] font-black", saude.alertasCriticos > 0 ? 'text-destructive' : saude.alertasAbertos > 0 ? 'text-orange-500' : 'text-success')}>
                {saude.carregando ? '...' : saude.alertasAbertos}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border/30">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-[11px] font-black uppercase tracking-tighter">Preventivas atrasadas</span>
              </div>
              <span className={cn("text-[11px] font-black", saude.preventivasAtrasadas > 0 ? 'text-orange-500' : 'text-success')}>
                {saude.carregando ? '...' : saude.preventivasAtrasadas}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-muted/20 border border-border/30">
              <div className="flex items-center gap-2">
                <Wrench className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-[11px] font-black uppercase tracking-tighter">Última manutenção</span>
              </div>
              <span className="text-[11px] font-bold text-muted-foreground text-right">
                {saude.carregando ? '...' : dataLegivel(saude.ultimaManutencaoEm)}
              </span>
            </div>
          </div>
        </div>

        {/* Alerta derivado do estado real da manutenção */}
        <div
          className={cn(
            'p-3 rounded-xl border flex gap-3 items-start',
            alerta.tom === 'critico'
              ? 'bg-destructive/5 border-destructive/20'
              : alerta.tom === 'atencao'
                ? 'bg-orange-500/5 border-orange-500/20'
                : 'bg-success/5 border-success/20'
          )}
        >
          {alerta.tom === 'ok' ? (
            <ShieldCheck className="h-4 w-4 text-success shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className={cn('h-4 w-4 shrink-0 mt-0.5', alerta.tom === 'critico' ? 'text-destructive' : 'text-orange-500')} />
          )}
          <div className="space-y-1">
            <p
              className={cn(
                'text-[11px] font-black uppercase',
                alerta.tom === 'critico' ? 'text-destructive' : alerta.tom === 'atencao' ? 'text-orange-500' : 'text-success'
              )}
            >
              {alerta.titulo}
            </p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">{alerta.texto}</p>
          </div>
        </div>
      </CardContent>

      <div className="p-4 border-t border-border/50 bg-muted/20 shrink-0">
        {/* Etapa 084: o botao nao tinha acao. Os logs completos existem em
            /admin/telemetria, entao ele passa a ser o link para la. */}
        <Button asChild variant="outline" size="sm" className="w-full text-[11px] font-black uppercase tracking-widest h-8 border-primary/20 hover:bg-primary/10">
          <Link to="/admin/telemetria">Visualizar Logs Completos</Link>
        </Button>
      </div>
    </Card>
  );
}