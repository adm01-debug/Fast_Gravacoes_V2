import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from '@/lib/recharts';
import { Activity, Gauge, TrendingUp, AlertTriangle, CheckCircle2, Cpu, Bell, CalendarClock, Wrench, ShieldCheck, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { clickableProps } from '@/lib/a11y';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useSaudeManutencao } from '@/features/maintenance/hooks/useSaudeManutencao';
import { useFleetTelemetry } from '@/features/production/hooks/useFleetTelemetry';

function dataLegivel(iso: string | null): string {
  if (!iso) return 'sem registro';
  try {
    return format(parseISO(iso), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return 'sem registro';
  }
}

/** Media so das maquinas que tiveram ciclo; null quando nenhuma teve. */
function media(valores: Array<number | null>): number | null {
  const medidos = valores.filter((v): v is number => v !== null);
  if (medidos.length === 0) return null;
  return medidos.reduce((soma, v) => soma + v, 0) / medidos.length;
}

export function TechnicalTelemetryPanel() {
  const [activeMetric, setActiveMetric] = useState<'oee' | 'produced'>('oee');
  const saude = useSaudeManutencao();
  const frota = useFleetTelemetry();

  const maquinas = frota.data ?? [];
  const oeeMedio = media(maquinas.map((m) => m.oee));
  const produzido = maquinas.reduce((soma, m) => soma + m.produced, 0);
  const perdas = maquinas.reduce((soma, m) => soma + m.losses, 0);
  const mtbfMedio = media(maquinas.map((m) => m.mtbf));
  const calculadoEm = maquinas[0]?.calculatedAt ?? null;
  const serie = maquinas.map((m) => ({
    nome: m.machineName,
    oee: m.oee ?? 0,
    produced: m.produced,
  }));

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
            Telemetria da Frota
          </CardTitle>
          <Badge variant="outline" className="text-[11px] bg-muted/30 text-muted-foreground border-muted-foreground/20">
            {calculadoEm ? dataLegivel(calculadoEm) : 'SEM MEDIÇÃO'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 flex-1 overflow-y-auto space-y-6 custom-scrollbar">
        {/* machine_health_metrics: metrica mais recente de cada maquina, gravada
            pelo cron refresh-machine-health-metrics. Sem medicao o painel diz
            isso — nao desenha numero inventado. */}
        {frota.isError ? (
          <div className="p-4 rounded-2xl bg-destructive/5 border border-destructive/20 space-y-3">
            <div className="flex gap-2 items-start">
              <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-[11px] font-black uppercase text-destructive">Telemetria indisponível</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  A leitura das métricas de saúde das máquinas falhou. Nenhum número abaixo representa a frota.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void frota.refetch()}
              className="w-full text-[11px] font-black uppercase tracking-widest h-8"
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              Tentar novamente
            </Button>
          </div>
        ) : frota.isLoading ? (
          <p className="text-[11px] text-muted-foreground py-8 text-center">Carregando telemetria da frota…</p>
        ) : maquinas.length === 0 ? (
          <div className="p-4 rounded-2xl bg-muted/20 border border-border/30 flex gap-3 items-start">
            <Gauge className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-[11px] font-black uppercase text-muted-foreground">Nenhuma métrica calculada</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                A rotina diária ainda não encontrou produção concluída para medir. Assim que houver OS finalizada
                em máquina, o OEE e as perdas aparecem aqui.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* KPIs da frota — clicar troca a série do gráfico */}
            <div className="grid grid-cols-2 gap-2">
              <div
                {...clickableProps(() => setActiveMetric('oee'), { label: 'Selecionar métrica OEE' })}
                className={cn(
                  "p-3 rounded-xl border transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  activeMetric === 'oee' ? "bg-blue-500/10 border-blue-500/50 shadow-lg shadow-blue-500/10" : "bg-muted/30 border-border/50 hover:bg-muted/50"
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <Gauge className={cn("h-3 w-3", activeMetric === 'oee' ? "text-blue-500" : "text-muted-foreground")} />
                  <CheckCircle2 className="h-2.5 w-2.5 text-success" />
                </div>
                <p className="text-[11px] font-bold uppercase text-muted-foreground group-hover:text-foreground transition-colors">OEE médio</p>
                <p className="text-lg font-black tracking-tight">{oeeMedio === null ? 'sem medição' : `${oeeMedio.toFixed(1)}%`}</p>
              </div>

              <div
                {...clickableProps(() => setActiveMetric('produced'), { label: 'Selecionar métrica produção' })}
                className={cn(
                  "p-3 rounded-xl border transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  activeMetric === 'produced' ? "bg-orange-500/10 border-orange-500/50 shadow-lg shadow-orange-500/10" : "bg-muted/30 border-border/50 hover:bg-muted/50"
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <TrendingUp className={cn("h-3 w-3", activeMetric === 'produced' ? "text-orange-500" : "text-muted-foreground")} />
                  <AlertTriangle className={cn("h-2.5 w-2.5", perdas > 0 ? "text-orange-500" : "text-success")} />
                </div>
                <p className="text-[11px] font-bold uppercase text-muted-foreground group-hover:text-foreground transition-colors">Produzido</p>
                <p className="text-lg font-black tracking-tight">{produzido}</p>
              </div>
            </div>

            {/* Serie por maquina */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase text-muted-foreground tracking-widest">
                  {activeMetric === 'oee' ? 'OEE por máquina' : 'Produção por máquina'}
                </span>
                <span className="text-[11px] font-bold text-muted-foreground">{maquinas.length} máq.</span>
              </div>

              <div className="h-48 w-full p-2 rounded-2xl bg-black/20 border border-white/5 shadow-inner">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={serie}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff05" />
                    <XAxis dataKey="nome" hide />
                    <YAxis hide domain={[0, 'dataMax']} />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '10px', backdropFilter: 'blur(8px)' }}
                      itemStyle={{ color: '#fff' }}
                      labelStyle={{ color: '#888', marginBottom: '4px' }}
                    />
                    <Bar
                      dataKey={activeMetric}
                      fill={activeMetric === 'oee' ? "#3b82f6" : "#f97316"}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Resumo da frota */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-primary/10 to-transparent border border-primary/20">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 rounded-lg bg-primary/20">
                  <Cpu className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="text-[11px] font-black uppercase text-primary">Resumo da frota</p>
                  <p className="text-[11px] text-muted-foreground">Última métrica de cada máquina</p>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-[11px] font-bold uppercase">
                  <span>Perdas no período</span>
                  <span className={cn(perdas > 0 ? 'text-orange-500' : 'text-success')}>{perdas}</span>
                </div>
                <div className="flex justify-between text-[11px] font-bold uppercase">
                  <span>MTBF médio</span>
                  <span>{mtbfMedio === null ? 'sem medição' : `${mtbfMedio.toFixed(1)} h`}</span>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Saúde da manutenção: números reais de maintenance_alerts/schedules/records */}
        <div className="space-y-3">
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
