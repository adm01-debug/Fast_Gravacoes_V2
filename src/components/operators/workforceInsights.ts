import type { OperatorProductivityMetrics } from '@/features/production/hooks/useOperatorProductivity';
import type { OperatorGoal } from '@/features/production/hooks/useOperatorGoals';

export type InsightType = 'success' | 'warning' | 'info' | 'tip';

export interface Insight {
  type: InsightType;
  title: string;
  description: string;
}

export function pct(value: number): string {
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
