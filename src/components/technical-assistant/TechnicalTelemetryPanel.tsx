import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from '@/lib/recharts';
import { Activity, Gauge, AlertTriangle, CheckCircle2, Cpu, Loader2, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { clickableProps } from '@/lib/a11y';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useFleetTelemetry } from '@/features/production/hooks/useFleetTelemetry';

type Metrica = 'oee' | 'produced';

/**
 * Telemetria real das maquinas.
 *
 * Antes este painel desenhava Math.random() a cada 3s e ainda afirmava
 * "vibracao anomala detectada no eixo Z", "API Latency 12ms" e "GPU Clusters 4
 * active" — nenhum desses numeros vinha de lugar algum. Agora a serie sai de
 * `machine_health_metrics` (rotina refresh_machine_health_metrics) e o painel
 * admite quando nao ha medicao em vez de inventar.
 */
export function TechnicalTelemetryPanel() {
  const [metrica, setMetrica] = useState<Metrica>('oee');
  const { data, isLoading, isError, refetch, isFetching } = useFleetTelemetry(12);

  const maquinas = data ?? [];
  const comOee = maquinas.filter((m) => m.oee !== null);
  const oeeMedio = comOee.length
    ? comOee.reduce((soma, m) => soma + (m.oee ?? 0), 0) / comOee.length
    : null;
  const piorMtbf = maquinas
    .filter((m) => m.mtbf !== null)
    .sort((a, b) => (a.mtbf ?? 0) - (b.mtbf ?? 0))[0];

  return (
    <Card className="h-full border-l rounded-none border-y-0 border-r-0 glass-card bg-background/30 backdrop-blur-xl flex flex-col">
      <CardHeader className="py-4 border-b border-border/50 shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-black uppercase tracking-tighter flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Telemetria das Máquinas
          </CardTitle>
          <Badge
            variant="outline"
            className={cn(
              'text-[11px] border-muted-foreground/20',
              isError ? 'text-destructive bg-destructive/5' : 'text-muted-foreground bg-muted/30',
            )}
          >
            {isError ? 'SEM DADOS' : 'TEMPO REAL'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 flex-1 overflow-y-auto space-y-6 custom-scrollbar">
        {isLoading && (
          <div className="flex flex-col items-center gap-2 py-10 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <p className="text-[10px] font-bold uppercase tracking-widest">Lendo métricas das máquinas</p>
          </div>
        )}

        {isError && (
          <div className="p-4 rounded-xl border border-destructive/30 bg-destructive/5 space-y-2">
            <p className="text-[10px] font-black uppercase text-destructive">Não foi possível ler a telemetria</p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              O painel não inventa número: sem resposta do banco, a série fica vazia.
            </p>
            <Button size="sm" variant="outline" className="h-7 text-[11px] font-black uppercase" onClick={() => void refetch()}>
              <RefreshCw className="h-3 w-3 mr-1" /> Tentar de novo
            </Button>
          </div>
        )}

        {!isLoading && !isError && maquinas.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
            <Cpu className="h-5 w-5" />
            <p className="text-[10px] font-bold uppercase tracking-widest">Nenhuma métrica calculada</p>
            <p className="text-[11px] max-w-[220px] leading-relaxed">
              A rotina <span className="font-mono">refresh_machine_health_metrics</span> ainda não gravou uma janela
              para as máquinas.
            </p>
          </div>
        )}

        {!isLoading && maquinas.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div
                {...clickableProps(() => setMetrica('oee'), { label: 'Selecionar métrica OEE' })}
                className={cn(
                  'p-3 rounded-xl border transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  metrica === 'oee'
                    ? 'bg-primary/10 border-primary/50 shadow-lg shadow-primary/10'
                    : 'bg-muted/30 border-border/50 hover:bg-muted/50',
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <Gauge className={cn('h-3 w-3', metrica === 'oee' ? 'text-primary' : 'text-muted-foreground')} />
                  <CheckCircle2 className="h-2.5 w-2.5 text-success" />
                </div>
                <p className="text-[11px] font-bold uppercase text-muted-foreground group-hover:text-foreground transition-colors">OEE médio</p>
                <p className="text-lg font-black tracking-tight">
                  {oeeMedio === null ? '—' : `${oeeMedio.toFixed(1)}%`}
                </p>
              </div>

              <div
                {...clickableProps(() => setMetrica('produced'), { label: 'Selecionar métrica produzido' })}
                className={cn(
                  'p-3 rounded-xl border transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  metrica === 'produced'
                    ? 'bg-blue-500/10 border-blue-500/50 shadow-lg shadow-blue-500/10'
                    : 'bg-muted/30 border-border/50 hover:bg-muted/50',
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <Activity className={cn('h-3 w-3', metrica === 'produced' ? 'text-blue-500' : 'text-muted-foreground')} />
                  <CheckCircle2 className="h-2.5 w-2.5 text-success" />
                </div>
                <p className="text-[11px] font-bold uppercase text-muted-foreground group-hover:text-foreground transition-colors">Produzido</p>
                <p className="text-lg font-black tracking-tight">
                  {maquinas.reduce((soma, m) => soma + m.produced, 0).toLocaleString('pt-BR')}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                  {metrica === 'oee' ? 'OEE por máquina' : 'Produção por máquina'}
                </span>
                {isFetching && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
              </div>

              <div className="h-48 w-full p-2 rounded-2xl bg-black/20 border border-white/5 shadow-inner">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={maquinas} layout="vertical" margin={{ left: 4, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#ffffff05" />
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="machineName" width={70} tick={{ fontSize: 9, fill: '#888' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '10px' }}
                      itemStyle={{ color: '#fff' }}
                      labelStyle={{ color: '#888', marginBottom: '4px' }}
                    />
                    <Bar
                      dataKey={metrica}
                      fill={metrica === 'oee' ? 'hsl(var(--primary))' : '#3b82f6'}
                      radius={[0, 6, 6, 0]}
                      animationDuration={800}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <details className="rounded-2xl border border-white/5 bg-black/20 px-2 py-1">
                <summary className="cursor-pointer text-[11px] font-black uppercase tracking-widest text-muted-foreground">Ver dados em tabela</summary>
                <div className="overflow-x-auto pb-1">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="text-left text-muted-foreground uppercase">
                        <th scope="col" className="py-1">Máquina</th>
                        <th scope="col" className="py-1 text-right">{metrica === 'oee' ? 'OEE (%)' : 'Produzido'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {maquinas.map((m) => (
                        <tr key={`tab-${m.machineName}`} className="border-t border-white/5">
                          <th scope="row" className="py-1 text-left font-bold">{m.machineName}</th>
                          <td className="py-1 text-right">{m[metrica] ?? '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border/30">
                <span className="text-[10px] font-black uppercase tracking-tighter">Máquinas com métrica</span>
                <span className="text-[10px] font-black text-primary">{maquinas.length}</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border/30">
                <span className="text-[10px] font-black uppercase tracking-tighter">Perdas registradas</span>
                <span className="text-[10px] font-black">
                  {maquinas.reduce((soma, m) => soma + m.losses, 0).toLocaleString('pt-BR')}
                </span>
              </div>
              {piorMtbf?.mtbf !== null && piorMtbf && (
                <div className="p-3 rounded-xl bg-orange-500/5 border border-orange-500/20 flex gap-3 items-start">
                  <AlertTriangle className="h-4 w-4 text-orange-500 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-[10px] font-black uppercase text-orange-500">Atenção: {piorMtbf.machineName}</p>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Menor tempo médio entre falhas da frota: {piorMtbf.mtbf?.toFixed(1)}h.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>

      <div className="p-4 border-t border-border/50 bg-muted/20 shrink-0">
        <Button asChild variant="outline" size="sm" className="w-full text-[11px] font-black uppercase tracking-widest h-8 border-primary/20 hover:bg-primary/10">
          <Link to="/admin/telemetria">Visualizar Logs Completos</Link>
        </Button>
      </div>
    </Card>
  );
}
