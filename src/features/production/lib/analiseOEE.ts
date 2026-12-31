/** Item de menor valor entre os que produziram; valor 0 = sem producao no periodo. */
const menorComProducao = <T>(itens: T[], valor: (item: T) => number): T | undefined =>
  itens.filter((i) => valor(i) > 0).sort((a, b) => valor(a) - valor(b))[0];

/** A.11.7: frase do cartao de performance, com a tecnica de menor performance. */
export function montarAlertaDeTecnica(
  byTechnique: { techniqueName: string; averagePerformance: number }[],
): string {
  const pior = menorComProducao(byTechnique, (t) => t.averagePerformance);
  return pior
    ? `A técnica ${pior.techniqueName} tem a menor performance (${pior.averagePerformance.toFixed(1)}%).`
    : 'Nenhuma técnica com produção no período.';
}

/**
 * A.11.7: texto do banner de analise do dashboard de OEE.
 *
 * O texto citava sempre o primeiro Studio da lista (ordem do mapa, nao o pior)
 * e comparava com 85 fixo, ignorando a meta da empresa (oee_target).
 */
export function montarAnaliseOEE(
  data: {
    hasOEEData: boolean;
    overallOEE: number;
    byStudio: { studioName: string; oee: number }[];
    byMaterial: { material: string; oee: number }[];
  },
  meta: number,
): string {
  if (!data.hasOEEData) {
    return 'Sem jobs finalizados neste período — configure um intervalo com produção concluída para ver a análise preditiva.';
  }
  const piorStudio = menorComProducao(data.byStudio, (studio) => studio.oee) ?? data.byStudio[0];
  const piorMaterial = menorComProducao(data.byMaterial, (m) => m.oee);
  if (data.overallOEE >= meta) {
    return `Sua operação atingiu a meta de ${meta}% de OEE. A sincronia entre Studios e Materiais está otimizada.`;
  }
  const falta = Math.max(0, meta - data.overallOEE).toFixed(1);
  return `Detectamos gargalos no Studio ${piorStudio?.studioName || 'Principal'}. A performance com ${piorMaterial?.material || 'materiais variados'} pode ser melhorada em ${falta}% para atingir a meta de ${meta}%.`;
}
