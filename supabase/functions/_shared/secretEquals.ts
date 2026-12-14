/**
 * Comparação de segredos em tempo constante.
 *
 * `a === b` em JS sai no primeiro byte diferente: o tempo de resposta vaza
 * quantos caracteres iniciais o atacante acertou (timing attack). Toda
 * comparação de segredo — CRON_SECRET, chave de API, HMAC — passa por aqui.
 * Fica no nível de _shared (e não em auth.ts) para cronAuth não arrastar o
 * módulo inteiro de auth só para comparar duas strings.
 */
export function secretEquals(a: string, b: string): boolean {
  if (a.length !== b.length) {
    // Consome esforço equivalente antes de falhar, para não vazar o tamanho.
    let noop = 0;
    for (let i = 0; i < Math.max(a.length, b.length); i++) noop |= 1;
    void noop;
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}