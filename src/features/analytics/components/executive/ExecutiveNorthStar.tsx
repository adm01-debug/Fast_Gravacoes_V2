import { useNavFeedback } from '@/hooks/useNavFeedback';
import { Clock, Lightbulb, ShieldCheck, Target, TrendingUp, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AutonomousEventLog } from '@/components/autonomous/AutonomousEventLog';
import type { ExecutiveKPIs } from '@/features/analytics/hooks/useExecutiveDashboard';
import { tecladoDeAcao } from '@/lib/tecladoDeAcao';

export function ExecutiveNorthStar({ kpis }: { kpis: ExecutiveKPIs }) {
  const navigate = useNavigate();
  // A.18.73: o toque que troca de tela responde antes da rota montar.
  const { avancar: avancarImediato } = useNavFeedback();
  // A.9.64/A.9.84: os dois primeiros cartões traziam números fixos (15% acima
  // da média, ganho de até 4,2%, pico em 48h) sem cálculo nenhum. Agora leem
  // só o que o período mediu; sem máquina medida, o cartão não aparece.
  // So entra na comparacao maquina com OEE medido: a lista vem na ordem do
  // cadastro, entao o "melhor" precisa ser o maior OEE, nao o primeiro item.
  const maquinasMedidas = kpis.machinePerformance.filter(m => m.oee !== null);
  const melhorMaquina = [...maquinasMedidas].sort((a, b) => (b.oee ?? 0) - (a.oee ?? 0))[0];
  const piorMaquina = [...maquinasMedidas].sort((a, b) => (a.oee ?? 0) - (b.oee ?? 0))[0];
  const tecnicaLider = kpis.techniqueDistribution[0];
  return (
    <>
{/* Autonomous Control & North Star Metric Section */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[420px]">
          <div className="lg:col-span-1 h-full overflow-hidden">
             <AutonomousEventLog />
          </div>
          <Card className="glass-card lg:col-span-1 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent h-full flex flex-col cursor-pointer hover:border-primary/40 transition-all" onPointerDown={avancarImediato} onClick={() => navigate('/oee')} {...tecladoDeAcao(() => navigate('/oee'))} aria-label="Abrir o OEE (North Star Metric)">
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
                AI Operational Insights
              </CardTitle>
              <CardDescription>Análise inteligente de performance do período</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 flex-1 overflow-y-auto pr-2 custom-scrollbar">
              {(melhorMaquina || piorMaquina) && (
                <div className="p-4 rounded-xl bg-warning/10 border border-amber-500/20 flex items-start gap-4 hover:bg-warning/15 transition-all duration-300">
                  <div className="h-10 w-10 rounded-full bg-warning/20 flex items-center justify-center flex-shrink-0">
                    <TrendingUp className="h-5 w-5 text-warning" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm">Onde está o ganho</h4>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {piorMaquina && melhorMaquina && piorMaquina.machine !== melhorMaquina.machine ? (
                        <>
                          <span className="text-foreground font-semibold">{piorMaquina.machine}</span> opera com OEE de {piorMaquina.oee?.toFixed(1)}%, contra {melhorMaquina.oee?.toFixed(1)}% de <span className="text-foreground font-semibold">{melhorMaquina.machine}</span>. Igualar o setup das duas vale {((melhorMaquina.oee ?? 0) - (piorMaquina.oee ?? 0)).toFixed(1)} p.p. de OEE nesta máquina.
                        </>
                      ) : (
                        <>
                          {melhorMaquina
                            ? <>A máquina com melhor OEE medido no período é <span className="text-foreground font-semibold">{melhorMaquina.machine}</span> ({melhorMaquina.oee?.toFixed(1)}%). Não há outra máquina medida para comparar.</>
                            : 'Nenhuma máquina teve OEE medido no período.'}
                        </>
                      )}
                    </p>
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-start gap-4 hover:bg-blue-500/15 transition-all duration-300">
                <div className="h-10 w-10 rounded-full bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                  <Clock className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Fila em produção</h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Há <span className="text-foreground font-semibold">{kpis.totalJobsInProgress} OS</span> em andamento e <span className="text-foreground font-semibold">{kpis.totalPiecesProduced.toFixed(0)} peças</span> produzidas no período{tecnicaLider ? <>; a técnica com mais OS é <span className="text-foreground font-semibold">{tecnicaLider.technique}</span> ({tecnicaLider.count})</> : null}. O prazo das OS depende do cronograma de cada uma — veja a lista em Produção.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-4 hover:bg-emerald-500/15 transition-all duration-300">
                <div className="h-10 w-10 rounded-full bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
                  <Clock className="h-5 w-5 text-emerald-600" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Tempo de ciclo</h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {kpis.averageCycleTime > 0 ? (
                      <>Cada OS concluída levou em média <span className="text-foreground font-semibold">{kpis.averageCycleTime.toFixed(0)} min</span>, medido do início ao fim das {kpis.totalJobsCompleted.toFixed(0)} OS do período.</>
                    ) : (
                      <>Tempo de ciclo não medido: nenhuma OS do período tem início e fim registrados. Sem as duas marcações o sistema não estima o número.</>
                    )}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-start gap-4 hover:bg-purple-500/15 transition-all duration-300">
                <div className="h-10 w-10 rounded-full bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                  <ShieldCheck className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Qualidade no período</h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Taxa de qualidade de <span className="text-foreground font-semibold">{kpis.qualityRate.toFixed(1)}%</span> e {kpis.totalPiecesLost.toFixed(0)} peças perdidas em {kpis.totalJobsCompleted.toFixed(0)} OS concluídas. Indicadores calculados sobre os registros de produção do período, não sobre uma projeção fixa.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
    </>
  );
}
