import { BrainCircuit, Clock, Lightbulb, Target, TrendingUp, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AutonomousEventLog } from '@/components/autonomous/AutonomousEventLog';
import type { ExecutiveKPIs } from '@/features/analytics/hooks/useExecutiveDashboard';

export function ExecutiveNorthStar({ kpis }: { kpis: ExecutiveKPIs }) {
  // Insights calculados a partir dos KPIs do período. Nada aqui é inventado:
  // quando o dado não existe, o card diz que não existe em vez de estimar.
  const totalPorTecnica = kpis.techniqueDistribution.reduce((soma, t) => soma + t.count, 0);
  const tecnicaLider = kpis.techniqueDistribution[0];
  const participacaoLider = tecnicaLider && totalPorTecnica > 0
    ? (tecnicaLider.count / totalPorTecnica) * 100
    : null;
  const comOee = kpis.machinePerformance.filter(
    (maquina): maquina is typeof maquina & { oee: number } => maquina.oee !== null,
  );
  const maquinaMenorOee = comOee.reduce<(typeof comOee)[number] | null>(
    (pior, atual) => (pior === null || atual.oee < pior.oee ? atual : pior),
    null,
  );
  const oeeMedio = comOee.length > 0
    ? comOee.reduce((soma, maquina) => soma + maquina.oee, 0) / comOee.length
    : null;
  const maquinasSemOee = kpis.machinePerformance.length - comOee.length;
  const pecasAvaliadas = kpis.totalPiecesProduced + kpis.totalPiecesLost;

  return (
    <>
{/* Autonomous Control & North Star Metric Section */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[420px]">
          <div className="lg:col-span-1 h-full overflow-hidden">
             <AutonomousEventLog />
          </div>
          <Card className="glass-card lg:col-span-1 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent h-full flex flex-col cursor-pointer hover:border-primary/40 transition-all" onClick={() => toast.info('Drill-down: OEE Global')}>
            <CardHeader className="pb-0">
              <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                North Star Metric
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center pt-6 pb-8">
              <div className="relative w-48 h-48">
                <svg className="w-full h-full" viewBox="0 0 100 100">
                  <circle
                    className="text-muted/20 stroke-current"
                    strokeWidth="8"
                    fill="transparent"
                    r="42"
                    cx="50"
                    cy="50"
                  />
                  <circle
                    className="text-primary stroke-current transition-all duration-1000 ease-out"
                    strokeWidth="8"
                    strokeDasharray={`${kpis.productionEfficiency * 2.64}, 264`}
                    strokeLinecap="round"
                    fill="transparent"
                    r="42"
                    cx="50"
                    cy="50"
                    transform="rotate(-90 50 50)"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-4xl font-black">{kpis.productionEfficiency.toFixed(1)}%</span>
                  <span className="text-[10px] font-bold text-muted-foreground uppercase">OEE Global</span>
                </div>
              </div>
              <div className="mt-6 flex items-center gap-4 w-full">
                <div className="flex-1 text-center border-r border-border/50">
                  <p className="text-lg font-bold text-primary">{kpis.qualityRate.toFixed(1)}%</p>
                  <p className="text-[10px] text-muted-foreground uppercase">Qualidade</p>
                </div>
                <div className="flex-1 text-center">
                  <p className="text-lg font-bold text-primary">{kpis.machineUtilization.toFixed(1)}%</p>
                  <p className="text-[10px] text-muted-foreground uppercase">Utilização</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card lg:col-span-2 border-amber-500/20 bg-gradient-to-br from-amber-500/5 to-transparent relative overflow-hidden group h-full flex flex-col">
            <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
              <Zap className="h-32 w-32 text-warning" />
            </div>
            <CardHeader>
              <CardTitle className="text-sm font-semibold uppercase tracking-wider text-warning flex items-center gap-2">
                <Lightbulb className="h-4 w-4" />
                Sinais do Período
              </CardTitle>
              <CardDescription>Calculado a partir dos KPIs do período — sem estimativa</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 flex-1 overflow-y-auto pr-2 custom-scrollbar">
              <div className="p-4 rounded-xl bg-warning/10 border border-amber-500/20 flex items-start gap-4 hover:bg-warning/15 transition-all duration-300">
                <div className="h-10 w-10 rounded-full bg-warning/20 flex items-center justify-center flex-shrink-0">
                  <TrendingUp className="h-5 w-5 text-warning" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Concentração de Produção</h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {tecnicaLider && participacaoLider !== null ? (
                      <>
                        A técnica <span className="text-foreground font-semibold">{tecnicaLider.technique}</span> concentra{' '}
                        <span className="text-foreground font-semibold">{tecnicaLider.count} jobs</span>{' '}
                        ({participacaoLider.toFixed(0)}% do período).
                        {maquinaMenorOee && oeeMedio !== null ? (
                          <>
                            {' '}O menor OEE medido é o da máquina{' '}
                            <span className="text-foreground font-semibold">{maquinaMenorOee.machine}</span>{' '}
                            ({maquinaMenorOee.oee.toFixed(1)}%), contra média de {oeeMedio.toFixed(1)}% do parque.
                          </>
                        ) : (
                          ' Nenhuma máquina tem OEE medido no período para comparar.'
                        )}
                      </>
                    ) : (
                      'Nenhum job classificado por técnica no período.'
                    )}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-start gap-4 hover:bg-blue-500/15 transition-all duration-300">
                <div className="h-10 w-10 rounded-full bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                  <Clock className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Carga em Produção</h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    <span className="text-foreground font-semibold">{kpis.totalJobsInProgress} jobs</span> em produção e{' '}
                    <span className="text-foreground font-semibold">{kpis.activeMachines} de {kpis.totalMachines}</span>{' '}
                    máquinas ativas ({kpis.machineUtilization.toFixed(0)}% de utilização).{' '}
                    {kpis.averageCycleTime > 0
                      ? `Tempo médio de ciclo medido: ${kpis.averageCycleTime.toFixed(0)} min por OS.`
                      : 'Nenhuma OS com início e fim registrados no período: tempo de ciclo não medido.'}
                    {maquinasSemOee > 0 && ` ${maquinasSemOee} máquina(s) sem OEE no período.`}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-start gap-4 hover:bg-purple-500/15 transition-all duration-300">
                <div className="h-10 w-10 rounded-full bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                  <BrainCircuit className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Qualidade e Manutenção</h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {pecasAvaliadas > 0 ? (
                      <>
                        <span className="text-foreground font-semibold">{kpis.qualityRate.toFixed(1)}%</span> de aproveitamento:{' '}
                        {kpis.totalPiecesProduced} peças boas e {kpis.totalPiecesLost} perdidas de {pecasAvaliadas} apuradas.
                      </>
                    ) : (
                      'Nenhuma peça apurada no período.'
                    )}{' '}
                    {kpis.maintenanceCompleted} manutenção(ões) concluída(s) e {kpis.maintenancePending} pendente(s)
                    {kpis.averageDowntime > 0 && `, com ${kpis.averageDowntime.toFixed(0)} min de parada em média`}.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
    </>
  );
}
