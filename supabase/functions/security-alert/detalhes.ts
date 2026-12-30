/** Teto do `details` gravado em `security_events` (bytes do JSON). */
export const MAX_DETAILS_BYTES = 64 * 1024;

const tamanho = (valor: unknown): number =>
  new TextEncoder().encode(JSON.stringify(valor) ?? '').length;

/**
 * Troca os maiores campos por um marcador até o `details` caber no teto. Corta
 * em vez de recusar: recusar apagaria da trilha o evento inteiro (há chamador
 * que não confere o erro, como a assinatura eletrônica).
 */
export function limitarDetalhes(details: Record<string, unknown>): Record<string, unknown> {
  const original = tamanho(details);
  if (original <= MAX_DETAILS_BYTES) return details;

  const saida = { ...details };
  const campos = Object.entries(details)
    .map(([chave, valor]) => [chave, tamanho(valor)] as const)
    .sort((a, b) => b[1] - a[1]);
  let total = original;
  for (const [chave, bytes] of campos) {
    const marcador = { truncado: true, bytes };
    saida[chave] = marcador;
    total -= bytes - tamanho(marcador);
    if (total <= MAX_DETAILS_BYTES) return saida;
  }
  // Excesso de chaves (ou chaves gigantes): não há campo a preservar.
  return { truncado: true, bytes: original };
}

/**
 * Token do `Authorization`. O GoTrue aceita `bearer` minúsculo: comparar só
 * `Bearer ` deixava uma sessão passar no gate sem vincular o autor.
 */
export const tokenDoBearer = (header: string | null): string | null =>
  /^bearer\s+(\S+)$/i.exec(header ?? '')?.[1] ?? null;
