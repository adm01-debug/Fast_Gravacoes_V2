/**
 * Paginacao da importacao de negocios do Bitrix24 (etapa 126).
 *
 * Usa o modulo REAL da Edge Function — se a paginacao voltar a ler so a
 * primeira pagina, estes testes quebram.
 */
import { describe, it, expect } from 'vitest';

import {
  BITRIX_MAX_PAGES,
  fetchAllBitrixPages,
  type BitrixListPage,
} from '../../supabase/functions/bitrix24-sync/pagination';

const PAGE_SIZE = 50;

type Deal = { ID: string };

/** Fake da API REST: `total` negocios servidos em paginas de 50, como o Bitrix24. */
function fakeBitrixList(total: number) {
  const starts: number[] = [];
  const fetchPage = (start: number): Promise<BitrixListPage<Deal>> => {
    starts.push(start);
    const slice = Array.from(
      { length: Math.max(0, Math.min(PAGE_SIZE, total - start)) },
      (_, i) => ({ ID: String(start + i + 1) }),
    );
    const next = start + slice.length;
    return Promise.resolve({
      result: slice,
      total,
      next: next < total ? next : undefined,
    });
  };
  return { fetchPage, starts };
}

describe('fetchAllBitrixPages', () => {
  it('importa todas as paginas, nao so a primeira (120 negocios em 3 paginas)', async () => {
    const api = fakeBitrixList(120);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage);

    // A versao anterior chamava crm.deal.list sem `start` e usava
    // `result.result || []`: ficava com 50 destes 120.
    expect(page.items).toHaveLength(120);
    expect(page.items[0].ID).toBe('1');
    expect(page.items[119].ID).toBe('120');
    expect(page.reportedTotal).toBe(120);
    expect(page.pages).toBe(3);
    expect(page.truncated).toBe(false);
    // O que foi importado casa com o total informado pela API.
    expect(page.items.length).toBe(page.reportedTotal);
  });

  it('reenvia em start o deslocamento que a API devolveu em next', async () => {
    const api = fakeBitrixList(120);

    await fetchAllBitrixPages<Deal>(api.fetchPage);

    expect(api.starts).toEqual([0, 50, 100]);
  });

  it('uma unica pagina faz uma unica chamada', async () => {
    const api = fakeBitrixList(12);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage);

    expect(page.items).toHaveLength(12);
    expect(api.starts).toEqual([0]);
    expect(page.truncated).toBe(false);
  });

  it('para no teto de paginas e marca a importacao como incompleta', async () => {
    const api = fakeBitrixList(1000);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, 3);

    expect(page.pages).toBe(3);
    expect(page.items).toHaveLength(150);
    expect(page.truncated).toBe(true);
    expect(page.reportedTotal).toBe(1000);
    expect(api.starts).toEqual([0, 50, 100]);
  });

  it('teto invalido cai no padrao em vez de nao paginar', async () => {
    const api = fakeBitrixList(120);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, Number.NaN);

    expect(page.items).toHaveLength(120);
    expect(BITRIX_MAX_PAGES).toBeGreaterThan(1);
  });

  it('next que nao avanca nao gira para sempre', async () => {
    let calls = 0;
    const page = await fetchAllBitrixPages<Deal>(() => {
      calls++;
      // API devolvendo sempre o mesmo deslocamento: sem corte, releria a
      // mesma pagina ate o teto.
      return Promise.resolve({ result: [{ ID: 'x' }], total: 999, next: 0 });
    });

    expect(calls).toBe(1);
    expect(page.items).toHaveLength(1);
    expect(page.truncated).toBe(false);
  });

  it('pagina vazia encerra o laco', async () => {
    let calls = 0;
    const page = await fetchAllBitrixPages<Deal>(() => {
      calls++;
      return Promise.resolve({ result: [], total: 300, next: 50 });
    });

    expect(calls).toBe(1);
    expect(page.items).toEqual([]);
    expect(page.reportedTotal).toBe(300);
  });

  it('resposta sem result ou nula nao quebra a importacao', async () => {
    const vazia = await fetchAllBitrixPages<Deal>(() => Promise.resolve(null));
    expect(vazia.items).toEqual([]);
    expect(vazia.reportedTotal).toBeNull();

    const semArray = await fetchAllBitrixPages<Deal>(() =>
      Promise.resolve({ result: undefined, total: '0' }));
    expect(semArray.items).toEqual([]);
    expect(semArray.reportedTotal).toBe(0);
  });

  it('aceita total e next como texto, como o Bitrix24 as vezes devolve', async () => {
    const pages: BitrixListPage<Deal>[] = [
      { result: [{ ID: '1' }], total: '2', next: '50' },
      { result: [{ ID: '2' }], total: '2' },
    ];
    let i = 0;

    const page = await fetchAllBitrixPages<Deal>(() => Promise.resolve(pages[i++]));

    expect(page.items.map((d) => d.ID)).toEqual(['1', '2']);
    expect(page.reportedTotal).toBe(2);
    expect(page.pages).toBe(2);
  });
});
