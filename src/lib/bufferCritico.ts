/**
 * A.9.108: o limite de buffer critico e uma porcentagem de ocupacao, mas era
 * lido de `bottleneckRiskMinutes` (minutos, padrao 480). Um valor de 480% nunca
 * disparava o alerta como critico e o alerta de balanceamento gravava 480 dentro
 * de um campo percentual. A chave propria `criticalBufferPercentage` separa as
 * duas unidades; `bottleneckRiskMinutes` volta a significar apenas minutos de
 * carga na coluna (gargalo).
 */
export const BUFFER_PERCENT_KEY = 'criticalBufferPercentage';

/** Ocupacao (%) a partir da qual o balanceamento de carga vira alerta critico. */
export const BUFFER_CRITICO_PADRAO = 100;

/**
 * Resolve o limite percentual aceitando apenas 0 < valor <= 100. Configuracao
 * antiga guardou 480 (minutos) nesta posicao: isso nao e percentual valido e cai
 * no padrao em vez de silenciar o alerta critico.
 */
export function resolverBufferCriticoPercent(valor: unknown): number {
  const numero = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
  if (typeof numero !== 'number' || !Number.isFinite(numero)) return BUFFER_CRITICO_PADRAO;
  if (numero <= 0 || numero > 100) return BUFFER_CRITICO_PADRAO;
  return numero;
}