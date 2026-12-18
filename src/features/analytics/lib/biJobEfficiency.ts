/** Rótulo usado quando a OS não tem produção registrada: nada a medir. */
export const EFICIENCIA_NAO_MEDIDA = '--';

/**
 * Rendimento real de uma OS, na mesma definição que o gráfico diário e o
 * desempenho por técnica do BI já usam (`src/pages/BIDashboard.tsx`):
 * peças boas sobre peças produzidas.
 *
 * `produced_quantity` nulo ou zero significa "não registrado", não "100%":
 * nesse caso devolve `EFICIENCIA_NAO_MEDIDA` em vez de um número de exemplo.
 */
export function jobEfficiencyLabel(job: {
  produced_quantity?: number | null;
  lost_pieces?: number | null;
}): string {
  const produced = job.produced_quantity ?? 0;
  if (produced <= 0) return EFICIENCIA_NAO_MEDIDA;
  const lost = job.lost_pieces ?? 0;
  return `${Math.max(0, ((produced - lost) / produced) * 100).toFixed(1)}%`;
}
