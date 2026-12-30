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
    byMaterial: { material: string }[];
  },
  meta: number,
): string {
  if (!data.hasOEEData) {
    return 'Sem jobs finalizados neste período — configure um intervalo com produção concluída para ver a análise preditiva.';
  }
  const comProducao = data.byStudio.filter((studio) => studio.oee > 0);
  const piorStudio = [...comProducao].sort((a, b) => a.oee - b.oee)[0] ?? data.byStudio[0];
  if (data.overallOEE >= meta) {
    return `Sua operação atingiu a meta de ${meta}% de OEE. A sincronia entre Studios e Materiais está otimizada.`;
  }
  const falta = Math.max(0, meta - data.overallOEE).toFixed(1);
  return `Detectamos gargalos no Studio ${piorStudio?.studioName || 'Principal'}. A performance com ${data.byMaterial[0]?.material || 'materiais variados'} pode ser melhorada em ${falta}% para atingir a meta de ${meta}%.`;
}
