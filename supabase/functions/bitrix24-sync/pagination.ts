/**
 * Paginacao das listas REST do Bitrix24 (crm.deal.list e afins).
 *
 * A API devolve no maximo 50 registros por chamada, sinaliza a pagina seguinte
 * no campo `next` (deslocamento a reenviar em `start`) e informa no `total`
 * quantos registros casam com o filtro. Sem o laco abaixo a importacao lia so
 * a primeira pagina e descartava o resto em silencio.
 *
 * Modulo sem dependencias de proposito: roda no Deno (Edge Function) e no
 * Vitest (suite em src/test/bitrix24Pagination.test.ts).
 */

/** Teto de paginas por execucao, para nao estourar o tempo da Edge Function. */
export const BITRIX_MAX_PAGES = 40;

export interface BitrixListPage<T> {
  result?: T[] | null;
  next?: number | string | null;
  total?: number | string | null;
}

export interface BitrixListResult<T> {
  /** Registros acumulados de todas as paginas lidas. */
  items: T[];
  /** `total` informado pela API, ou null quando a resposta nao traz. */
  reportedTotal: number | null;
  /** Quantas paginas foram lidas. */
  pages: number;
  /** true quando o teto de paginas interrompeu a leitura antes do fim. */
  truncated: boolean;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Le todas as paginas de uma lista do Bitrix24, repetindo `fetchPage` com o
 * deslocamento devolvido em `next` ate a API parar de indicar proxima pagina
 * ou o teto `maxPages` ser atingido.
 */
export async function fetchAllBitrixPages<T>(
  fetchPage: (start: number) => Promise<BitrixListPage<T> | null | undefined>,
  maxPages: number = BITRIX_MAX_PAGES,
): Promise<BitrixListResult<T>> {
  const pageCap = Number.isFinite(maxPages) && maxPages >= 1 ? Math.trunc(maxPages) : BITRIX_MAX_PAGES;
  const items: T[] = [];
  let reportedTotal: number | null = null;
  let start = 0;
  let pages = 0;
  let truncated = false;

  for (;;) {
    const page = await fetchPage(start);
    pages++;

    const batch = Array.isArray(page?.result) ? page.result : [];
    items.push(...batch);

    if (reportedTotal === null) {
      reportedTotal = toFiniteNumber(page?.total);
    }

    const next = toFiniteNumber(page?.next);
    // `next` ausente = ultima pagina. `next <= start` seria um deslocamento que
    // nao avanca: sem este corte o laco releria a mesma pagina ate o teto.
    if (next === null || next <= start || batch.length === 0) break;

    if (pages >= pageCap) {
      truncated = true;
      break;
    }

    start = next;
  }

  return { items, reportedTotal, pages, truncated };
}
