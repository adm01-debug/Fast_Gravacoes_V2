/**
 * Regra de cobertura de estoque usada por `calculate-inventory-intelligence`.
 *
 * `days_of_supply` e o numero que as telas mostram como "em quantos dias
 * acabam". Antes a funcao calculava o consumo medio e nao gravava nada, entao
 * quem lia o estoque inventava o prazo — o painel de cadeia de suprimentos
 * exibia 4 h e "Resiliencia 98%" fixos.
 */

export interface StockCoverageInput {
  /** Saldo atual do item (unidades). */
  currentStock: number | string | null;
  /** Quantidade consumida no periodo observado. */
  consumedInWindow: number;
  /** Tamanho da janela em dias. */
  windowDays: number;
}

export interface StockCoverageResult {
  dailyUsageAvg: number;
  /** null = nao houve consumo no periodo; prazo nao pode ser estimado. */
  daysOfSupply: number | null;
}

export function computeStockCoverage({
  currentStock,
  consumedInWindow,
  windowDays,
}: StockCoverageInput): StockCoverageResult {
  const dias = windowDays > 0 ? windowDays : 30;
  const consumo = Number.isFinite(consumedInWindow) && consumedInWindow > 0 ? consumedInWindow : 0;
  const dailyUsageAvg = consumo / dias;

  if (dailyUsageAvg <= 0) {
    return { dailyUsageAvg: 0, daysOfSupply: null };
  }

  const saldo = Number(currentStock ?? 0);
  const diasCobertura = Number.isFinite(saldo) ? Math.max(0, saldo) / dailyUsageAvg : 0;

  // Uma casa decimal: a tela mostra "0,5 dias" e nao "0,4999999".
  return { dailyUsageAvg, daysOfSupply: Math.round(diasCobertura * 10) / 10 };
}

/** Item pede atencao quando esta abaixo do minimo ou acaba em ate 7 dias. */
export function isStockUrgent({
  currentStock,
  minStockLevel,
  daysOfSupply,
}: {
  currentStock: number;
  minStockLevel: number;
  daysOfSupply: number | null;
}): boolean {
  if (currentStock < minStockLevel) return true;
  return daysOfSupply !== null && daysOfSupply <= 7;
}
