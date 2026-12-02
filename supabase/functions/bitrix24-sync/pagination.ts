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

/**
 * Teto de paginas por BLOCO, nao por lista: 40 paginas = 2000 negocios lidos
 * de uma vez, e `nextStart` devolve o deslocamento para o bloco seguinte.
 *
 * O teto nao existe pelo custo de ler as paginas (sao 40 chamadas HTTP). Ele
 * existe porque quem consome estas paginas grava negocio por negocio: o laco
 * de upsert em index.ts faz 1 a 2 idas e voltas sequenciais ao Supabase POR
 * negocio, e e isso que consome o tempo da invocacao. O teto limita quantos
 * negocios uma invocacao precisa gravar; o resto entra na proxima, a partir de
 * `nextStart`.
 */
export const BITRIX_MAX_PAGES = 40;

/**
 * Pausa entre paginas. O Bitrix24 limita as requisicoes por segundo e responde
 * QUERY_LIMIT_EXCEEDED quando estoura; sem a pausa as 40 chamadas saiam em
 * sequencia imediata.
 */
export const BITRIX_PAGE_DELAY_MS = 250;

export interface BitrixListPage<T> {
  result?: T[] | null;
  next?: number | string | null;
  total?: number | string | null;
}

/** Por que o laco parou de pedir paginas. */
export type BitrixStopReason =
  /** A API nao indicou proxima pagina. */
  | 'end'
  /** O teto de paginas deste bloco foi atingido. */
  | 'page-cap'
  /** A API devolveu um deslocamento que nao avanca. */
  | 'stalled-offset'
  /** A API devolveu uma pagina vazia ainda indicando proxima. */
  | 'empty-page';

export interface BitrixListResult<T> {
  /** Registros acumulados de todas as paginas lidas neste bloco. */
  items: T[];
  /** `total` informado pela API, ou null quando a resposta nao traz. */
  reportedTotal: number | null;
  /** Quantas paginas foram lidas. */
  pages: number;
  /** true quando o teto de paginas interrompeu a leitura antes do fim. */
  truncated: boolean;
  /** Deslocamento em que este bloco comecou (0 = do inicio da lista). */
  startOffset: number;
  /**
   * Deslocamento a reenviar em `start` na proxima execucao, ou null quando a
   * lista acabou. Guardado pelo chamador para retomar de onde parou.
   */
  nextStart: number | null;
  /** Qual das causas de parada encerrou o laco. */
  stopReason: BitrixStopReason;
  /**
   * true quando o que foi lido alcanca o `total` informado pela API. Falso em
   * QUALQUER causa de parada que tenha deixado registros para tras — teto,
   * deslocamento travado, pagina vazia ou lista encerrada cedo.
   */
  complete: boolean;
  /** Mensagem da incompletude (quantos de quantos e por que), ou null. */
  incompleteReason: string | null;
}

export interface BitrixPaginationOptions {
  /** Deslocamento inicial, para retomar um bloco interrompido. */
  startOffset?: number;
  /** Pausa entre paginas em ms (0 desliga). Padrao: BITRIX_PAGE_DELAY_MS. */
  delayMs?: number;
  /** Injetavel nos testes para nao esperar de verdade. */
  sleep?: (ms: number) => Promise<void>;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const STOP_REASON_TEXT: Record<BitrixStopReason, string> = {
  end: 'a API encerrou a lista antes do total informado',
  'page-cap': 'teto de paginas por execucao atingido',
  'stalled-offset': 'a API devolveu um deslocamento que nao avanca',
  'empty-page': 'a API devolveu uma pagina vazia ainda indicando proxima',
};

/**
 * Le as paginas de uma lista do Bitrix24, repetindo `fetchPage` com o
 * deslocamento devolvido em `next` ate a API parar de indicar proxima pagina
 * ou o teto `maxPages` deste bloco ser atingido.
 */
export async function fetchAllBitrixPages<T>(
  fetchPage: (start: number) => Promise<BitrixListPage<T> | null | undefined>,
  maxPages: number = BITRIX_MAX_PAGES,
  options: BitrixPaginationOptions = {},
): Promise<BitrixListResult<T>> {
  const pageCap = Number.isFinite(maxPages) && maxPages >= 1 ? Math.trunc(maxPages) : BITRIX_MAX_PAGES;
  const requestedOffset = toFiniteNumber(options.startOffset);
  const startOffset = requestedOffset !== null && requestedOffset > 0 ? Math.trunc(requestedOffset) : 0;
  const requestedDelay = toFiniteNumber(options.delayMs);
  const delayMs = requestedDelay !== null && requestedDelay >= 0 ? Math.trunc(requestedDelay) : BITRIX_PAGE_DELAY_MS;
  const sleep = options.sleep ?? defaultSleep;

  const items: T[] = [];
  let reportedTotal: number | null = null;
  let start = startOffset;
  let pages = 0;
  let truncated = false;
  let stopReason: BitrixStopReason = 'end';
  let nextStart: number | null = null;

  for (;;) {
    const page = await fetchPage(start);
    pages++;

    const batch = Array.isArray(page?.result) ? page.result : [];
    items.push(...batch);

    if (reportedTotal === null) {
      reportedTotal = toFiniteNumber(page?.total);
    }

    const next = toFiniteNumber(page?.next);

    // `next` ausente = ultima pagina.
    if (next === null) {
      stopReason = 'end';
      nextStart = null;
      break;
    }

    // Pagina vazia ainda indicando proxima: continuar daqui nao traria nada.
    if (batch.length === 0) {
      stopReason = 'empty-page';
      nextStart = null;
      break;
    }

    // `next <= start` e um deslocamento que nao avanca: sem este corte o laco
    // releria a mesma pagina ate o teto. A retomada vai depois do que foi lido.
    if (next <= start) {
      stopReason = 'stalled-offset';
      nextStart = start + batch.length;
      break;
    }

    if (pages >= pageCap) {
      truncated = true;
      stopReason = 'page-cap';
      nextStart = next;
      break;
    }

    start = next;
    if (delayMs > 0) await sleep(delayMs);
  }

  // Posicao alcancada na lista: de onde o bloco partiu mais o que ele leu.
  const reachedOffset = startOffset + items.length;
  const complete = reportedTotal === null
    ? stopReason === 'end'
    : reachedOffset >= reportedTotal;
  const incompleteReason = complete
    ? null
    : `Importacao incompleta: ${reachedOffset} de ${reportedTotal ?? '?'} negocios (${STOP_REASON_TEXT[stopReason]})`
      + (nextStart === null ? '' : `; proxima execucao retoma em ${nextStart}`);

  return {
    items,
    reportedTotal,
    pages,
    truncated,
    startOffset,
    nextStart,
    stopReason,
    complete,
    incompleteReason,
  };
}

/**
 * Status do historico de sincronizacao. `complete` ja compara o que entrou com
 * o `total` informado pela API, entao importacao incompleta nunca vira
 * 'success' — seja qual for a causa da parada.
 */
export function derivePullStatus(
  input: { errors: number; synced: number; complete: boolean },
): 'success' | 'partial' | 'error' {
  if (input.errors > 0) return input.synced > 0 ? 'partial' : 'error';
  return input.complete ? 'success' : 'partial';
}

/**
 * Deslocamento de retomada guardado no `details` da ultima importacao, ou 0
 * para comecar do inicio da lista. Filtro diferente (outra categoria) = outra
 * lista: o deslocamento guardado nao serve.
 */
export function resumeStartFromDetails(details: unknown, categoryId?: string | null): number {
  if (!details || typeof details !== 'object') return 0;
  const record = details as Record<string, unknown>;
  if ((record.categoryId ?? null) !== (categoryId ?? null)) return 0;
  const saved = toFiniteNumber(record.nextStart);
  return saved !== null && saved > 0 ? Math.trunc(saved) : 0;
}
