/**
 * A.6.7 - o leitor de QR abria a OS no quadro pelo endere?o can?nico, mas todo
 * "Voltar" dentro do Kanban (bot?o, breadcrumb, tecla) subia para a rota pai
 * (`/dashboard`), n?o para o scanner. Quem estava conferindo 30 etiquetas
 * precisava reabrir o leitor a cada OS. O link do scanner carrega `origem`;
 * o Voltar do quadro usa esse valor quando ele aponta para dentro do app.
 */
export const SCANNER_PATH = '/scanner';

const PARAM_ORIGEM = 'origem';

/**
 * L? o caminho de retorno embutido no link. S? aceita caminho relativo
 * (`/algo`) para nunca navegar para fora do app nem abrir um destino externo
 * vindo de um QR adulterado.
 */
export function scannerReturnPath(search: URLSearchParams): string | null {
  const origem = search.get(PARAM_ORIGEM);
  if (!origem) return null;
  if (!origem.startsWith('/') || origem.startsWith('//')) return null;
  return origem;
}

/** Monta o link do scanner com o caminho de volta preservado. */
export function withScannerReturnLink(search: URLSearchParams): string {
  const next = new URLSearchParams(search);
  if (!next.get(PARAM_ORIGEM)) next.set(PARAM_ORIGEM, SCANNER_PATH);
  return `${SCANNER_PATH}?${next.toString()}`;
}
