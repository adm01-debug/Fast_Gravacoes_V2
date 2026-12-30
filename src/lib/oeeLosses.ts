// Perda (em pontos percentuais) de cada componente do OEE no periodo.
// `useOEE` ja entrega `100 - componente`; a conta fica aqui para a tela de
// Heatmap e o simulador mostrarem o mesmo numero com a mesma definicao.
export interface OeeLossesInput {
  overallAvailability: number;
  overallPerformance: number;
  overallQuality: number;
  availabilityLosses?: number;
  performanceLosses?: number;
  qualityLosses?: number;
}

export interface OeeLosses {
  availability: number;
  performance: number;
  quality: number;
  total: number;
}

export type OeeLossComponent = keyof Omit<OeeLosses, 'total'>;

export function oeeLosses(medido: OeeLossesInput): OeeLosses {
  const availability = medido.availabilityLosses ?? 100 - medido.overallAvailability;
  const performance = medido.performanceLosses ?? 100 - medido.overallPerformance;
  const quality = medido.qualityLosses ?? 100 - medido.overallQuality;
  return {
    availability,
    performance,
    quality,
    total: availability + performance + quality,
  };
}

/** Perda que mais pesa no periodo; null quando nenhuma perda foi medida. */
export function largestLoss(perdas: OeeLosses): OeeLossComponent | null {
  if (perdas.total <= 0) return null;
  return (['availability', 'performance', 'quality'] as OeeLossComponent[]).reduce((maior, atual) =>
    perdas[atual] > perdas[maior] ? atual : maior,
  );
}

export const OEE_LOSS_LABELS: Record<OeeLossComponent, string> = {
  availability: 'Disponibilidade',
  performance: 'Performance',
  quality: 'Qualidade',
};
