import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Sparkles, ArrowUpRight, AlertCircle, CheckCircle2, Clock, ChevronDown, Zap, Target, TrendingUp, Cpu, RefreshCcw, Info, Activity } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

import { useOEEAlerts } from '@/features/production';
import { useABCCosts } from '@/hooks/useABCCosts';
import { useBusinessConfig } from '@/features/admin';
import { operatingWindowMinutes } from '@/lib/businessHours';
import {
  OEE_COMPONENTS,
  componentValue,
  projectOee,
  weakestComponent,
  type OeeComponent,
  type OeeComponents,
} from '@/lib/oeeScenario';
import { Slider } from '@/components/ui/slider';

interface BIAIInsightsProps {
  biMetrics: {
    periodLossRate: number;
    periodCompletedJobs: number;
    periodCompletedPieces: number;
    periodLostPieces: number;
    toDoJobs: number;
    periodJobsList?: Array<{ quantity?: number | null; status?: string | null }>;
    dailyTrend?: Array<{
      date: string;
      produced: number;
      jobs: number;
    }>;
  };
  oeeData: {
    overallOEE: number;
    overallAvailability: number;
    overallPerformance: number;
    overallQuality: number;
  };
}

export function BIAIInsights({ biMetrics, oeeData }: BIAIInsightsProps) {
  useOEEAlerts(); // Activate real-time OEE threshold monitoring while viewing BI
  const { averageUnitCost } = useABCCosts();
  const { getConfig } = useBusinessConfig();
  const oeeComponents: OeeComponents = {
    availability: oeeData.overallAvailability,
    performance: oeeData.overallPerformance,
    quality: oeeData.overallQuality,
  };
  const [expandedInsight, setExpandedInsight] = useState<number | null>(null);
  const [targetComponent, setTargetComponent] = useState<OeeComponent>(() =>
    weakestComponent(oeeComponents),
  );
  const [targetValue, setTargetValue] = useState<number>(() =>
    Math.max(85, Math.ceil(componentValue(oeeComponents, weakestComponent(oeeComponents)))),
  );
  const [simulationResult, setSimulationResult] = useState<{
    oee: number;
    productionCost: number;
    risk: string;
    component: OeeComponent;
    target: number;
  } | null>(null);

  const projectedOee = projectOee(oeeComponents, targetComponent, targetValue);

  const runSimulation = () => {
    if (projectedOee == null) return;
    setSimulationResult({
      oee: projectedOee,
      // custo medio ABC (custos alocados as pecas produzidas) x pecas: e CUSTO.
      productionCost: biMetrics.periodCompletedPieces * (averageUnitCost ?? 0),
      risk: biMetrics.periodLossRate > 5 ? 'Elevado' : 'Nominal',
      component: targetComponent,
      target: targetValue,
    });
  };

  const insights = useMemo(() => {
    // actionHref opcional: o botao de acao do insight so aparece quando ha
    // destino real (etapa 084).
    const list: Array<{
      title: string;
      description: string;
      details: string;
      type: string;
      icon: typeof Clock;
      impact: string;
      action: string;
      actionHref?: string;
      remedy: string;
    }> = [];

    // Projeção a partir de dados reais: peças ainda pendentes (soma de
    // `quantity` das OS não finalizadas do período) divididas pela cadência
    // que o próprio sistema já mediu (peças finalizadas / horas trabalhadas).
    // A jornada vem de `business_config.operating_hours`; 7,5h é só o
    // fallback quando a configuração não carregou.
    const pendingJobs = (biMetrics.periodJobsList ?? []).filter(
      (j) => !['finished', 'cancelled'].includes(j.status ?? ''),
    );
    const totalRemainingPieces = pendingJobs.reduce((sum, j) => sum + (j.quantity ?? 0), 0);
    const operatingHours = getConfig<{ start?: string; end?: string }>('operating_hours', {});
    const hoursPerDay = operatingWindowMinutes(operatingHours) / 60;
    const workedDays = Math.max((biMetrics.dailyTrend ?? []).length, 1);
    const piecesPerHour = biMetrics.periodCompletedPieces / (workedDays * hoursPerDay);
    const hasCadence = Number.isFinite(piecesPerHour) && piecesPerHour > 0;
    const hoursToClear = hasCadence ? totalRemainingPieces / piecesPerHour : Infinity;
    const daysToClear = totalRemainingPieces === 0
      ? '0'
      : hasCadence
        ? Math.ceil(hoursToClear / hoursPerDay).toString()
        : 'sem base';

    list.push({
      title: "Projeção de Fluxo Operacional",
      description:
        totalRemainingPieces === 0
          ? `Nenhuma peça pendente no período. Ciclo de conclusão: 0 dias.`
          : hasCadence
            ? `Backlog de ${biMetrics.toDoJobs} pedidos (${totalRemainingPieces.toLocaleString('pt-BR')} peças). Na cadência atual de ${piecesPerHour.toFixed(1)} peças/hora, o ciclo estimado é de ${daysToClear} dias.`
            : `Backlog de ${biMetrics.toDoJobs} pedidos (${totalRemainingPieces.toLocaleString('pt-BR')} peças). Sem produção concluída no período, não há cadência para projetar o prazo.`,
      // "processamento neural" e a meta de 75 unidades eram texto fixo: nao
      // vinham de nenhuma medicao. Agora o detalhe repete a cadencia real.
      details: hasCadence
        ? `Cadência medida no período: ${piecesPerHour.toFixed(1)} peças/hora em ${workedDays} dia(s) úteis de ${hoursPerDay.toFixed(1)} h. Acima dessa cadência o backlog cresce mais rápido do que a produção conclui.`
        : `Nenhuma peça concluída no período: sem cadência medida, o prazo do backlog fica sem base de cálculo.`,
      type: "info",
      icon: Clock,
      impact: "Médio",
      action: "Otimizar Sequenciamento",
      // Sem actionHref: nao existe tela de sequenciamento para onde mandar.
      // O ganho de 22% era numero inventado. O sistema nao mede tempo de setup
      // por ordem, entao a recomendacao nao promete percentual.
      remedy: "Agrupe ordens do mesmo material em sequência para trocar menos a matriz entre lotes."
    });

    if (oeeData.overallOEE < 65) {
      list.push({
        title: "Déficit de Eficiência (OEE)",
        description: `OEE em ${oeeData.overallOEE.toFixed(1)}%. Perda de capacidade produtiva detectada.`,
        details: "O principal limitador é a disponibilidade técnica. Abra a telemetria por máquina para ver onde as micro-paradas se concentram antes de culpar a performance.",
        type: "warning",
        icon: AlertCircle,
        impact: "Crítico",
        action: "Ver Telemetria",
        // Etapa 084: o botao de acao so aparece quando ha para onde ir. Este
        // tem: o painel de telemetria mostra as micro-paradas por maquina.
        actionHref: "/admin/telemetria",
        remedy: "Audite os sensores de alimentação de material das máquinas com pior disponibilidade no período para reduzir micro-paradas."
      });
    }

    if (biMetrics.periodLossRate > 4) {
      const financialImpact = biMetrics.periodLostPieces * averageUnitCost;
      list.push({
        title: "Vulnerabilidade de Qualidade",
        description: `Impacto direto de R$ ${financialImpact.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} em perdas de material este mês.`,
        // "lotes de alta densidade" descrevia um padrao que o sistema nao
        // mede. O detalhe passa a citar a taxa de perda e as pecas perdidas.
        details: `Taxa de perda de ${biMetrics.periodLossRate.toFixed(1)}% no período (${biMetrics.periodLostPieces.toLocaleString('pt-BR')} peças contra ${biMetrics.periodCompletedPieces.toLocaleString('pt-BR')} concluídas). Revise a calibração de pressão, potência e velocidade da técnica que concentrou essas perdas.`,
        type: "danger",
        icon: Activity,
        impact: "Alto",
        action: "Auditar Qualidade",
        // Sem actionHref: nao existe tela de auditoria de qualidade.
        // O corte de 15% era numero inventado; o sistema nao tem curva de
        // refugo por velocidade para calcular o ganho.
        remedy: "Reduza a velocidade nominal nos lotes críticos até a taxa de refugo cair para a esperada."
      });
    }

    if (oeeData.overallOEE > 88) {
      list.push({
        title: "Standard de Excelência",
        description: "Processo em estabilidade máxima. OEE em zona de alta rentabilidade.",
        details: "Sincronia perfeita entre setups e execução. Momento ideal para introduzir novos produtos complexos na linha.",
        type: "success",
        icon: CheckCircle2,
        impact: "Máximo",
        action: "Expandir Protocolo",
        // Sem actionHref: nao ha acao de sistema por tras disso.
        remedy: "Replique os parâmetros térmicos atuais como padrão mandatório para todos os turnos."
      });
    }

    return list;
  }, [biMetrics, oeeData, averageUnitCost, getConfig]);

  return (
    <Card className="bg-black/60 border-primary/20 backdrop-blur-2xl overflow-hidden relative group h-full shadow-2xl">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-transparent pointer-events-none opacity-50" />
      <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 blur-[100px] pointer-events-none" />

      <CardHeader className="relative z-10 border-b border-white/5 bg-white/5 py-4">
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/20 shadow-[0_0_15px_rgba(14,165,233,0.3)]">
              <Sparkles className="h-5 w-5 text-primary animate-pulse" />
            </div>
            <div>
              <span className="text-title tracking-[0.2em] uppercase text-sm block">Core Inteligência</span>
              <span className="text-[10px] text-primary/60 font-mono tracking-widest uppercase">Neural Analytics 4.0</span>
            </div>
          </div>
          <div className="flex gap-1">
             {[1, 2, 3].map(i => (
               <div key={i} className="w-1 h-3 bg-primary/30 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.2}s` }} />
             ))}
          </div>
        </CardTitle>
      </CardHeader>

      <CardContent className="p-0 relative z-10">
        <div className="divide-y divide-white/5">
          {insights.map((insight, index) => (
            <motion.div
              key={index}
              initial={{ x: -30, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: index * 0.15 }}
              className={cn(
                "p-5 transition-all duration-500 cursor-pointer border-l-4 border-transparent group/item",
                expandedInsight === index ? "bg-primary/5 border-primary shadow-[inset_0_0_30px_rgba(14,165,233,0.05)]" : "hover:bg-white/5"
              )}
              onClick={() => setExpandedInsight(expandedInsight === index ? null : index)}
            >
              <div className="flex gap-5">
                <div className={cn(
                  "mt-1 p-3 rounded-xl h-fit shadow-lg transition-transform duration-300 group-hover/item:scale-110",
                  insight.type === 'success' ? "bg-success/10 text-success shadow-emerald-500/10" :
                  insight.type === 'warning' ? "bg-warning/10 text-warning shadow-amber-500/10" :
                  insight.type === 'danger' ? "bg-rose-500/10 text-rose-500 shadow-rose-500/10" :
                  "bg-primary/10 text-primary shadow-primary/10"
                )}>
                  <insight.icon className="h-5 w-5" />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm tracking-tight group-hover/item:text-primary transition-colors">{insight.title}</h4>
                    <div className="flex items-center gap-3">
                      <span className={cn(
                        "text-[11px] uppercase font-bold px-2.5 py-0.5 rounded-md border backdrop-blur-md",
                        insight.impact === 'Crítico' ? "border-rose-500/30 text-rose-500 bg-rose-500/5" :
                        insight.impact === 'Alto' ? "border-warning/30 text-warning bg-warning/5" :
                        "border-primary/30 text-primary bg-primary/5"
                      )}>
                        {insight.impact}
                      </span>
                      <div className={cn("transition-transform duration-300", expandedInsight === index && "rotate-180")}>
                        <ChevronDown className="h-4 w-4 text-white/30" />
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed font-medium">
                    {insight.description}
                  </p>

                  <AnimatePresence>
                    {expandedInsight === index && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-4 pb-2 space-y-4">
                          <div className="relative">
                            <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary/20 rounded-full" />
                            <p className="pl-4 text-[11px] text-primary/80 leading-relaxed italic">
                              "{insight.details}"
                            </p>
                          </div>

                          {insight.remedy && (
                            <div className="bg-gradient-to-r from-primary/10 to-transparent border border-primary/20 p-3 rounded-xl shadow-inner group/remedy">
                              <p className="text-[10px] text-primary font-bold uppercase mb-2 flex items-center gap-2">
                                <Zap className="h-3 w-3 text-primary animate-pulse" /> Protocolo de Ação Corretiva
                              </p>
                              <p className="text-[11px] text-white/90 leading-relaxed">
                                {insight.remedy}
                              </p>
                            </div>
                          )}

                          {insight.actionHref && (
                            <Button asChild size="sm" variant="outline" className="h-8 text-[10px] w-full border-primary/20 hover:bg-primary/20 hover:border-primary/40 group/btn transition-all">
                              <Link to={insight.actionHref}>
                                <span>{insight.action}</span>
                                <ArrowUpRight className="ml-2 h-3 w-3 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5 transition-transform" />
                              </Link>
                            </Button>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="p-5 bg-gradient-to-t from-primary/10 via-primary/5 to-transparent border-t border-primary/20">
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Cpu className="h-4 w-4 text-primary" />
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-primary rounded-full animate-ping" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-primary font-bold uppercase tracking-[0.1em]">Simulador de Cenário</span>
                  <span className="text-[11px] text-muted-foreground uppercase">OEE = disponibilidade × performance × qualidade</span>
                </div>
              </div>
              <Button
                onClick={runSimulation}
                disabled={projectedOee == null}
                size="sm"
                className="h-8 text-[10px] gap-2 bg-primary/20 hover:bg-primary/30 border border-primary/30 text-primary transition-all duration-500 shadow-[0_0_15px_rgba(14,165,233,0.1)]"
              >
                <Activity className="h-3 w-3" />
                CALCULAR CENÁRIO
              </Button>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                {OEE_COMPONENTS.map(({ id, label }) => (
                  <Button
                    key={id}
                    size="sm"
                    variant={targetComponent === id ? 'default' : 'outline'}
                    className="h-7 px-2 text-[10px]"
                    onClick={() => {
                      setTargetComponent(id);
                      setTargetValue(Math.max(85, Math.ceil(componentValue(oeeComponents, id))));
                      setSimulationResult(null);
                    }}
                  >
                    {label} {componentValue(oeeComponents, id).toFixed(1)}%
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <Slider
                  value={[targetValue]}
                  min={0}
                  max={100}
                  step={1}
                  disabled={projectedOee == null}
                  onValueChange={([valor]) => {
                    setTargetValue(valor);
                    setSimulationResult(null);
                  }}
                  className="flex-1"
                  aria-label="Meta do componente escolhido"
                />
                <span className="text-[11px] font-mono text-primary w-12 text-right">{targetValue}%</span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                {projectedOee == null
                  ? 'Sem disponibilidade, performance e qualidade medidas no período: não há cenário para calcular.'
                  : `Meta de ${targetValue}% em ${OEE_COMPONENTS.find((c) => c.id === targetComponent)?.label ?? ''} (medido ${componentValue(oeeComponents, targetComponent).toFixed(1)}%), outros componentes como estão.`}
              </p>
            </div>

            {simulationResult && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="grid grid-cols-2 gap-4 p-4 bg-black/60 border border-primary/30 rounded-2xl relative overflow-hidden group/result shadow-2xl"
              >
                <div className="absolute top-0 right-0 p-2 opacity-30 group-hover/result:opacity-100 transition-opacity">
                  <Button variant="ghost" size="icon" className="h-5 w-5 hover:bg-white/10" onClick={() => setSimulationResult(null)} aria-label={'Limpar simulação'}>
                    <RefreshCcw className="h-3 w-3" />
                  </Button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-[11px] text-primary/70 font-bold uppercase">
                    <Target className="h-3.5 w-3.5" /> OEE projetado
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-white tracking-tighter">{simulationResult.oee.toFixed(1)}%</span>
                    <div className="flex items-center text-[10px] text-success font-bold bg-success/10 px-1.5 py-0.5 rounded-md">
                      <TrendingUp className="h-2.5 w-2.5 mr-1" />
                      +{(simulationResult.oee - oeeData.overallOEE).toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="space-y-2 border-l border-white/10 pl-4">
                  <div className="flex items-center gap-2 text-[11px] text-primary/70 font-bold uppercase">
                    <TrendingUp className="h-3.5 w-3.5" /> Custo Produzido (estimado)
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-white tracking-tighter">
                      R$ {simulationResult.productionCost.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}
                    </span>
                    <div className="flex items-center text-[10px] text-success font-bold bg-success/10 px-1.5 py-0.5 rounded-md">
                      <TrendingUp className="h-2.5 w-2.5 mr-1" />
                      {averageUnitCost != null ? 'custo médio real' : 'sem custo médio'}
                    </div>
                  </div>
                </div>

                <div className="col-span-2 mt-2 pt-3 border-t border-white/5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Info className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] text-muted-foreground uppercase font-mono">
                      Conta explícita: A × P × Q com {OEE_COMPONENTS.find((c) => c.id === simulationResult.component)?.label} em {simulationResult.target}%. Não é medição
                    </span>
                  </div>
                  <Badge variant="outline" className="text-[11px] border-primary/30 text-primary py-0 px-2 h-4">
                    RISCO {simulationResult.risk.toUpperCase()}
                  </Badge>
                </div>
              </motion.div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] text-white/30 font-mono uppercase tracking-[0.2em] pt-2 border-t border-white/5">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" />
                <span>AI Agent Monitoring</span>
              </div>
              <span>v4.2.0-STABLE</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

