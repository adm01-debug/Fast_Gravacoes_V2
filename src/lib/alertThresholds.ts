/**
 * Fonte unica de escrita de `alert-thresholds` no localStorage.
 *
 * A.3.16: o painel de alertas do Kanban gravava o objeto inteiro com apenas os
 * limites de gargalo, apagando os demais limites configurados em Configuracoes
 * (buffers, OEE, energia, carga estimada). Quem lia a chave depois recebia
 * `undefined` e caia no padrao. A escrita passa a mesclar com o que ja existe.
 */
export const ALERT_THRESHOLDS_KEY = 'alert-thresholds';

export function lerLimitesDeAlerta(): Record<string, unknown> {
  try {
    const stored = localStorage.getItem(ALERT_THRESHOLDS_KEY);
    if (!stored) return {};
    const parsed: unknown = JSON.parse(stored);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function salvarLimitesDeAlerta(patch: Record<string, unknown>): void {
  try {
    localStorage.setItem(
      ALERT_THRESHOLDS_KEY,
      JSON.stringify({ ...lerLimitesDeAlerta(), ...patch })
    );
  } catch {
    // quota exceeded / localStorage bloqueado: o painel segue com o estado da tela.
  }
}
