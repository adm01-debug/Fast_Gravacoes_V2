import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BrainCircuit, TrendingUp, AlertCircle, Zap, CheckCircle2, Lightbulb, Inbox } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { OperatorProductivityMetrics } from '@/features/production/hooks/useOperatorProductivity';
import type { OperatorGoal } from '@/features/production/hooks/useOperatorGoals';
import { buildWorkforceInsights, pct, type Insight, type InsightType } from './workforceInsights';

/**
 * Etapa 073 (achado UI-15): o painel exibia quatro "recomendacoes de IA"
 * escritas no codigo, com nome de operador e percentuais fixos. Agora cada
 * leitura sai dos indicadores reais do periodo; sem dado, o bloco nao aparece.
 */

const ICONS: Record<InsightType, JSX.Element> = {
  success: <CheckCircle2 className="h-4 w-4 text-success" />,
  warning: <AlertCircle className="h-4 w-4 text-warning" />,
  info: <Zap className="h-4 w-4 text-blue-500" />,
  tip: <Lightbulb className="h-4 w-4 text-purple-500" />,
};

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
