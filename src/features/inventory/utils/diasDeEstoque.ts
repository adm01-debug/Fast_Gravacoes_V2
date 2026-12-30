/**
 * Leitura do sentinela de `inventory_items.days_of_supply`.
 *
 * O gatilho `tr_calculate_days_of_supply` roda em todo INSERT/UPDATE de
 * `inventory_items` e, quando não há consumo medido (`daily_usage_avg = 0`),
 * grava 999 por cima do null que a edge function acabou de calcular. Então 999
 * é sentinela de "sem dado", não três anos de estoque: mostrar o número cru ou
 * projetar data de esgotamento a partir dele mente para o operador.
 */
export const DIAS_SEM_CONSUMO = 999;

/** Dias de cobertura reais do item, ou null quando não há consumo medido. */
export function diasDeCobertura(dias: number | null | undefined): number | null {
  if (dias === null || dias === undefined || dias === DIAS_SEM_CONSUMO) return null;
  return dias;
}
