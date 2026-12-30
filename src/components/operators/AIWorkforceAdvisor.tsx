import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BrainCircuit, TrendingUp, AlertCircle, Zap, CheckCircle2, Lightbulb, Inbox } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { OperatorProductivityMetrics } from '@/features/production/hooks/useOperatorProductivity';
import type { OperatorGoal } from '@/features/production/hooks/useOperatorGoals';

/**
 * Etapa 073 (achado UI-15): o painel exibia quatro "recomendacoes de IA"
 * escritas no codigo, com nome de operador e percentuais fixos. Agora cada
 * leitura sai dos indicadores reais do periodo; sem dado, o bloco nao aparece.
 */

type InsightType = 'success' | 'warning' | 'info' | 'tip';

interface Insight {
  type: InsightType;
  title: string;
  description: string;
}

const ICONS: Record<InsightType, JSX.Element> = {
  success: <CheckCircle2 className="h-4 w-4 text-success" />,
  warning: <AlertCircle className="h-4 w-4 text-warning" />,
  info: <Zap className="h-4 w-4 text-blue-500" />,
  tip: <Lightbulb className="h-4 w-4 text-purple-500" />,
};

function pct(value: number): string {
  return `${value.toFixed(1)}%`;
}

/** Monta as leituras a partir dos operadores e das metas do periodo. */
export function buildWorkforceInsights(
  operators: OperatorProductivityMetrics[],
  goals: OperatorGoal[],
): Insight[] {
  const comProducao = operators.filter((o) => o.totalJobsCompleted > 0);
  if (comProducao.length === 0) return [];

  const insights: Insight[] = [];
  const media = comProducao.reduce((s, o) => s + o.efficiencyScore, 0) / comProducao.length;
  const acima = comProducao.filter((o) => o.efficiencyScore >= 70);
  const abaixo = comProducao.filter((o) => o.efficiencyScore < 50).sort((a, b) => a.efficiencyScore - b.efficiencyScore);

  if (acima.length > 0) {
    const nomes = acima.slice(0, 3).map((o) => o.operatorName).join(', ');
    insights.push({
      type: 'success',
      title: `${acima.length} operador${acima.length === 1 ? '' : 'es'} acima de 70% de efici\u00eancia`,
      description: `M\u00e9dia do per\u00edodo em ${pct(media)}. Em destaque: ${nomes}${acima.length > 3 ? ' e outros' : ''}.`,
    });
  }

  for (const o of abaixo.slice(0, 2)) {
    const maquinas = o.machineNames.length > 0 ? ` nas m\u00e1quinas ${o.machineNames.slice(0, 2).join(', ')}` : '';
    insights.push({
      type: 'warning',
      title: `${o.operatorName} abaixo do piso de efici\u00eancia`,
      description: `${pct(o.efficiencyScore)} com ${o.totalJobsCompleted} job(s) e ${o.totalPiecesLost} pe\u00e7a(s) perdida(s)${maquinas}. Vale conversar antes de redistribuir carga.`,
    });
  }

  const perdaAlta = comProducao.filter((o) => o.lossRate > 5).sort((a, b) => b.lossRate - a.lossRate);
  if (perdaAlta.length > 0) {
    const pior = perdaAlta[0];
    insights.push({
      type: 'tip',
      title: `Taxa de perda acima de 5% em ${perdaAlta.length} operador${perdaAlta.length === 1 ? '' : 'es'}`,
      description: `Maior \u00edndice: ${pior.operatorName} com ${pct(pior.lossRate)} (${pior.totalPiecesLost} de ${pior.totalPiecesProduced + pior.totalPiecesLost} pe\u00e7as).`,
    });
  }

  const lentos = comProducao
    .filter((o) => o.estimatedVsActualRatio > 1.2)
    .sort((a, b) => b.estimatedVsActualRatio - a.estimatedVsActualRatio);
  if (lentos.length > 0) {
    const pior = lentos[0];
    insights.push({
      type: 'info',
      title: `Estimativa estourada em ${lentos.length} operador${lentos.length === 1 ? '' : 'es'}`,
      description: `${pior.operatorName} levou ${pior.estimatedVsActualRatio.toFixed(1)}\u00d7 o tempo previsto na m\u00e9dia dos jobs.`,
    });
  }

  // Progresso da meta calculado aqui com os mesmos indicadores da pagina:
  // sem isso o painel diria progresso que ninguem apurou.
  const metasEmRisco: { nome: string; progresso: number }[] = [];
  for (const g of goals) {
    const op = comProducao.find((o) => o.operatorId === g.operator_id);
    if (!op) continue;
    const atual =
      g.goal_type === 'efficiency' ? op.efficiencyScore
      : g.goal_type === 'jobs_completed' ? op.totalJobsCompleted
      : g.goal_type === 'pieces_produced' ? op.totalPiecesProduced
      : op.lossRate;
    // Perda e o unico tipo em que menor e melhor.
    const progresso = g.goal_type === 'loss_rate'
      ? Math.min(100, (g.target_value / Math.max(atual, 0.01)) * 100)
      : Math.min(100, (atual / Math.max(g.target_value, 0.01)) * 100);
    if (progresso < 50) metasEmRisco.push({ nome: op.operatorName, progresso });
  }
  metasEmRisco.sort((a, b) => a.progresso - b.progresso);

  if (metasEmRisco.length > 0) {
    insights.push({
      type: 'warning',
      title: `${metasEmRisco.length} meta${metasEmRisco.length === 1 ? '' : 's'} abaixo de metade do alvo`,
      description: `Menor progresso: ${metasEmRisco[0].nome} com ${pct(metasEmRisco[0].progresso)} do alvo.`,
    });
  }

  return insights.slice(0, 6);
}

interface AIWorkforceAdvisorProps {
  operators: OperatorProductivityMetrics[];
  goals?: OperatorGoal[];
}

export function AIWorkforceAdvisor({ operators, goals = [] }: AIWorkforceAdvisorProps) {
  const insights = useMemo(() => buildWorkforceInsights(operators, goals), [operators, goals]);

  const comProducao = operators.filter((o) => o.totalJobsCompleted > 0);
  const media = comProducao.length > 0
    ? comProducao.reduce((s, o) => s + o.efficiencyScore, 0) / comProducao.length
    : 0;

  return (
    <Card className="glass-card border-primary/20 bg-primary/5 overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-primary" aria-hidden="true" />
            Leitura da equipe
          </CardTitle>
          <Badge variant="outline" className="text-[10px] uppercase font-bold border-primary/30 text-primary">
            {comProducao.length} operador{comProducao.length === 1 ? '' : 'es'}
          </Badge>
        </div>
        <CardDescription>Leituras calculadas a partir dos indicadores do per\u00edodo selecionado</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-3">
        {insights.length === 0 ? (
          <div className="flex items-start gap-3 p-3 rounded-lg bg-background/40 border border-border/50 text-muted-foreground">
            <Inbox className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <p className="text-xs leading-relaxed">
              Nenhum job conclu\u00eddo no per\u00edodo, ent\u00e3o n\u00e3o h\u00e1 leitura para fazer. Escolha outro intervalo acima.
            </p>
          </div>
        ) : (
          insights.map((insight, idx) => (
            <div
              key={`${insight.type}-${idx}`}
              className="flex items-start gap-3 p-3 rounded-lg bg-background/40 border border-border/50 hover:border-primary/30 transition-colors"
            >
              <div className="mt-0.5 shrink-0">{ICONS[insight.type]}</div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold leading-snug">{insight.title}</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">{insight.description}</p>
              </div>
            </div>
          ))
        )}
        <div className="pt-1">
          <Link
            to="/operators"
            className="p-3 rounded-xl bg-gradient-to-r from-primary/20 via-primary/10 to-transparent flex items-center justify-between hover:from-primary/30 transition-colors"
          >
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-tight">
                Efici\u00eancia m\u00e9dia: {pct(media)}
              </span>
            </div>
            <span className="text-[10px] uppercase font-bold text-primary">Ver metas</span>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
