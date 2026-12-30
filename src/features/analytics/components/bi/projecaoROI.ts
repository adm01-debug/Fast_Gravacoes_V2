import { BIMetrics } from '@/features/analytics/types';

/**
 * A.9.40: o cartao de ROI mostrava "100 - taxa de perda" como se fosse OEE e
 * somava 2 pontos percentuais fixos, exibindo o resultado como "Otimizacao de
 * OEE". OEE nao e o complemento da perda (perda e so a parcela de qualidade) e
 * a meta tem de ser configuravel (`business_config.kpi_thresholds.oee_target`).
 *
 * Regras:
 *   * OEE atual = OEE medido no periodo (useOEE), nao derivado da perda;
 *   * meta     = oee_target salvo; sem meta valida cai em World Class (85%);
 *   * quando o OEE medido ja supera a meta, o alvo do cartao e o teto de 98%
 *     (ganho de 1 ponto no maximo), para nao prometer queda.
 */
export const OEE_TETO = 98;
export const OEE_META_PADRAO = 85;
export const REDUCAO_DE_PERDA_PROJETADA = 0.5;

export interface ProjecaoROI {
  currentLossCost: number;
  potentialSaving: number;
  gainPercentage: string;
  currentOEE: number;
  targetOEE: number;
  metaOEE: number;
  hasRealOEE: boolean;
}

export function calcularProjecaoROI(
  biMetrics: Pick<BIMetrics, 'periodLostPieces'>,
  averageUnitCost: number,
  oeeMedido: number | null | undefined,
  metaSalva: unknown,
): ProjecaoROI {
  const totalLost = biMetrics.periodLostPieces || 0;
  const custoUnitario = Number.isFinite(averageUnitCost) ? averageUnitCost : 0;
  const currentLossCost = totalLost * custoUnitario;
  const potentialSaving = currentLossCost * REDUCAO_DE_PERDA_PROJETADA;

  const meta = Number(metaSalva);
  const metaOEE = Number.isFinite(meta) && meta > 0 && meta <= 100 ? meta : OEE_META_PADRAO;

  const medido = Number(oeeMedido);
  const hasRealOEE = Number.isFinite(medido) && medido > 0;
  const currentOEE = hasRealOEE ? Math.min(100, medido) : 0;

  const alvo = metaOEE > currentOEE ? metaOEE : Math.min(OEE_TETO, currentOEE + 1);
  const targetOEE = hasRealOEE ? Math.max(currentOEE, alvo) : metaOEE;

  return {
    currentLossCost,
    potentialSaving,
    gainPercentage: ((potentialSaving / (currentLossCost || 1)) * 100).toFixed(0),
    currentOEE,
    targetOEE,
    metaOEE,
    hasRealOEE,
  };
}