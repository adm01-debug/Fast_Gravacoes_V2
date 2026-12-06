/**
 * Paginacao da importacao de negocios do Bitrix24 (etapa 126).
 *
 * Usa o modulo REAL da Edge Function — se a paginacao voltar a ler so a
 * primeira pagina, estes testes quebram.
 */
import { describe, it, expect } from 'vitest';

import {
  BITRIX_MAX_PAGES,
  BITRIX_PAGE_DELAY_MS,
  derivePullStatus,
  fetchAllBitrixPages,
  resumeStartFromDetails,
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

/** Sem pausa real: a pausa entre paginas tem testes proprios mais abaixo. */
const semPausa = { delayMs: 0 } as const;

describe('fetchAllBitrixPages', () => {
  it('importa todas as paginas, nao so a primeira (120 negocios em 3 paginas)', async () => {
    const api = fakeBitrixList(120);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, undefined, semPausa);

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

    await fetchAllBitrixPages<Deal>(api.fetchPage, undefined, semPausa);

    expect(api.starts).toEqual([0, 50, 100]);
  });

  it('uma unica pagina faz uma unica chamada', async () => {
    const api = fakeBitrixList(12);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, undefined, semPausa);

    expect(page.items).toHaveLength(12);
    expect(api.starts).toEqual([0]);
    expect(page.truncated).toBe(false);
  });

  it('para no teto de paginas e marca a importacao como incompleta', async () => {
    const api = fakeBitrixList(1000);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, 3, semPausa);

    expect(page.pages).toBe(3);
    expect(page.items).toHaveLength(150);
    expect(page.truncated).toBe(true);
    expect(page.reportedTotal).toBe(1000);
    expect(api.starts).toEqual([0, 50, 100]);
  });

  it('teto invalido cai no padrao em vez de nao paginar', async () => {
    const api = fakeBitrixList(120);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, Number.NaN, semPausa);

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
    }, undefined, semPausa);

    expect(calls).toBe(1);
    expect(page.items).toHaveLength(1);
    expect(page.truncated).toBe(false);
  });

  it('pagina vazia encerra o laco', async () => {
    let calls = 0;
    const page = await fetchAllBitrixPages<Deal>(() => {
      calls++;
      return Promise.resolve({ result: [], total: 300, next: 50 });
    }, undefined, semPausa);

    expect(calls).toBe(1);
    expect(page.items).toEqual([]);
    expect(page.reportedTotal).toBe(300);
  });

  it('resposta sem result ou nula nao quebra a importacao', async () => {
    const vazia = await fetchAllBitrixPages<Deal>(() => Promise.resolve(null), undefined, semPausa);
    expect(vazia.items).toEqual([]);
    expect(vazia.reportedTotal).toBeNull();

    const semArray = await fetchAllBitrixPages<Deal>(() =>
      Promise.resolve({ result: undefined, total: '0' }), undefined, semPausa);
    expect(semArray.items).toEqual([]);
    expect(semArray.reportedTotal).toBe(0);
  });

  it('aceita total e next como texto, como o Bitrix24 as vezes devolve', async () => {
    const pages: BitrixListPage<Deal>[] = [
      { result: [{ ID: '1' }], total: '2', next: '50' },
      { result: [{ ID: '2' }], total: '2' },
    ];
    let i = 0;

    const page = await fetchAllBitrixPages<Deal>(() => Promise.resolve(pages[i++]), undefined, semPausa);

    expect(page.items.map((d) => d.ID)).toEqual(['1', '2']);
    expect(page.reportedTotal).toBe(2);
    expect(page.pages).toBe(2);
  });
});

describe('sinalizacao de incompletude por qualquer causa de parada (furo 1)', () => {
  it('pagina vazia antes do total informado nao conta como completa', async () => {
    const page = await fetchAllBitrixPages<Deal>(
      () => Promise.resolve({ result: [], total: 300, next: 50 }),
      undefined,
      semPausa,
    );

    // Antes: a parada por pagina vazia nao marcava nada e o historico
    // gravava 'success' com 0 de 300 negocios.
    expect(page.complete).toBe(false);
    expect(page.stopReason).toBe('empty-page');
    expect(page.incompleteReason).toMatch(/0 de 300/);
  });

  it('deslocamento que nao avanca nao conta como completa', async () => {
    const page = await fetchAllBitrixPages<Deal>(
      () => Promise.resolve({ result: [{ ID: 'x' }], total: 999, next: 0 }),
      undefined,
      semPausa,
    );

    expect(page.complete).toBe(false);
    expect(page.stopReason).toBe('stalled-offset');
    expect(page.incompleteReason).toMatch(/1 de 999/);
  });

  it('lista que acaba antes do total informado nao conta como completa', async () => {
    const page = await fetchAllBitrixPages<Deal>(
      () => Promise.resolve({ result: [{ ID: '1' }], total: 80 }),
      undefined,
      semPausa,
    );

    expect(page.items).toHaveLength(1);
    expect(page.stopReason).toBe('end');
    expect(page.complete).toBe(false);
    expect(page.incompleteReason).toMatch(/1 de 80/);
  });

  it('leitura completa segue completa', async () => {
    const api = fakeBitrixList(120);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, undefined, semPausa);

    expect(page.complete).toBe(true);
    expect(page.incompleteReason).toBeNull();
  });

  it('teto de paginas continua incompleto', async () => {
    const api = fakeBitrixList(1000);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, 3, semPausa);

    expect(page.complete).toBe(false);
    expect(page.stopReason).toBe('page-cap');
    expect(page.incompleteReason).toMatch(/150 de 1000/);
  });

  it('lista vazia de verdade (sem total) conta como completa', async () => {
    const page = await fetchAllBitrixPages<Deal>(
      () => Promise.resolve({ result: [], total: 0 }),
      undefined,
      semPausa,
    );

    expect(page.complete).toBe(true);
    expect(page.incompleteReason).toBeNull();
  });
});

describe('ponto de parada guardado (furo 2)', () => {
  it('devolve o deslocamento de retomada quando o teto corta a leitura', async () => {
    const api = fakeBitrixList(5000);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, 3, semPausa);

    expect(page.nextStart).toBe(150);
    expect(page.startOffset).toBe(0);
  });

  it('nao devolve retomada quando a lista acabou', async () => {
    const api = fakeBitrixList(120);

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, undefined, semPausa);

    expect(page.nextStart).toBeNull();
  });

  it('retoma do deslocamento guardado em vez de reler as paginas iniciais', async () => {
    const api = fakeBitrixList(5000);

    const bloco = await fetchAllBitrixPages<Deal>(api.fetchPage, 3, {
      ...semPausa,
      startOffset: 2000,
    });

    expect(api.starts).toEqual([2000, 2050, 2100]);
    expect(bloco.items[0].ID).toBe('2001');
    expect(bloco.startOffset).toBe(2000);
    expect(bloco.nextStart).toBe(2150);
    // A contagem de incompletude leva em conta de onde o bloco partiu.
    expect(bloco.incompleteReason).toMatch(/2150 de 5000/);
  });

  it('blocos encadeados cobrem a lista inteira: o teto deixa de ser permanente', async () => {
    // Sem o ponto de parada, toda execucao reliia as paginas iniciais e os
    // negocios acima do teto nunca entravam.
    const api = fakeBitrixList(2000);
    const vistos: string[] = [];
    let start = 0;
    let blocos = 0;

    for (;;) {
      const bloco = await fetchAllBitrixPages<Deal>(api.fetchPage, 2, {
        ...semPausa,
        startOffset: start,
      });
      blocos++;
      vistos.push(...bloco.items.map((d) => d.ID));
      if (bloco.nextStart === null) {
        expect(bloco.complete).toBe(true);
        break;
      }
      expect(bloco.complete).toBe(false);
      start = bloco.nextStart;
      expect(blocos).toBeLessThan(30);
    }

    expect(vistos).toHaveLength(2000);
    expect(vistos[0]).toBe('1');
    expect(vistos[1999]).toBe('2000');
    expect(blocos).toBe(20);
  });

  it('o ultimo bloco fecha o ciclo e nao pede retomada', async () => {
    const api = fakeBitrixList(150);

    const b1 = await fetchAllBitrixPages<Deal>(api.fetchPage, 2, semPausa);
    expect(b1.nextStart).toBe(100);

    const b2 = await fetchAllBitrixPages<Deal>(api.fetchPage, 2, {
      ...semPausa,
      startOffset: b1.nextStart ?? 0,
    });
    expect(b2.items).toHaveLength(50);
    expect(b2.nextStart).toBeNull();
    expect(b2.complete).toBe(true);
  });

  it('deslocamento travado tambem deixa retomada que avanca', async () => {
    const page = await fetchAllBitrixPages<Deal>(
      () => Promise.resolve({ result: [{ ID: 'a' }, { ID: 'b' }], total: 10, next: 0 }),
      undefined,
      semPausa,
    );

    expect(page.nextStart).toBe(2);
  });
});

describe('status gravado no historico (furo 1)', () => {
  it('importacao incompleta sem erro de item nao grava success', async () => {
    const api = fakeBitrixList(1000);
    const bloco = await fetchAllBitrixPages<Deal>(api.fetchPage, 3, semPausa);

    // Antes o status saia de `truncated`; a parada por pagina vazia ou por
    // deslocamento travado passava como 'success'.
    expect(derivePullStatus({ errors: 0, synced: 150, complete: bloco.complete })).toBe('partial');
  });

  it.each([
    ['pagina vazia', { result: [], total: 300, next: 50 }],
    ['deslocamento travado', { result: [{ ID: 'x' }], total: 999, next: 0 }],
    ['lista encerrada cedo', { result: [{ ID: 'x' }], total: 80 }],
  ])('%s tambem grava partial, nao success', async (_nome, resposta) => {
    const bloco = await fetchAllBitrixPages<Deal>(
      () => Promise.resolve(resposta as BitrixListPage<Deal>),
      undefined,
      semPausa,
    );

    expect(bloco.complete).toBe(false);
    expect(derivePullStatus({ errors: 0, synced: 1, complete: bloco.complete })).toBe('partial');
  });

  it('importacao completa grava success', async () => {
    const api = fakeBitrixList(120);
    const bloco = await fetchAllBitrixPages<Deal>(api.fetchPage, undefined, semPausa);

    expect(derivePullStatus({ errors: 0, synced: 120, complete: bloco.complete })).toBe('success');
  });

  it('erro de item continua mandando no status', () => {
    expect(derivePullStatus({ errors: 2, synced: 0, complete: true })).toBe('error');
    expect(derivePullStatus({ errors: 2, synced: 5, complete: true })).toBe('partial');
  });
});

describe('leitura do ponto de parada guardado (furo 2)', () => {
  it('retoma do nextStart gravado no historico', () => {
    expect(resumeStartFromDetails({ nextStart: 2000, categoryId: null })).toBe(2000);
    expect(resumeStartFromDetails({ nextStart: '2000', categoryId: null })).toBe(2000);
  });

  it('ciclo fechado recomeca do inicio da lista', () => {
    expect(resumeStartFromDetails({ nextStart: null, categoryId: null })).toBe(0);
    expect(resumeStartFromDetails({ categoryId: null })).toBe(0);
  });

  it('historico de outra categoria nao serve de ponto de parada', () => {
    expect(resumeStartFromDetails({ nextStart: 2000, categoryId: '7' }, '7')).toBe(2000);
    expect(resumeStartFromDetails({ nextStart: 2000, categoryId: '7' }, '9')).toBe(0);
    expect(resumeStartFromDetails({ nextStart: 2000, categoryId: null }, '7')).toBe(0);
  });

  it('details ausente ou invalido nao quebra a importacao', () => {
    expect(resumeStartFromDetails(null)).toBe(0);
    expect(resumeStartFromDetails(undefined)).toBe(0);
    expect(resumeStartFromDetails('nada')).toBe(0);
    expect(resumeStartFromDetails({ nextStart: 'abc', categoryId: null })).toBe(0);
    expect(resumeStartFromDetails({ nextStart: -5, categoryId: null })).toBe(0);
  });
});

describe('pausa entre paginas contra o limite do Bitrix24 (furo 4)', () => {
  it('pausa entre as paginas, sem pausar depois da ultima', async () => {
    const api = fakeBitrixList(120);
    const pausas: number[] = [];

    const page = await fetchAllBitrixPages<Deal>(api.fetchPage, undefined, {
      sleep: (ms) => {
        pausas.push(ms);
        return Promise.resolve();
      },
    });

    expect(page.pages).toBe(3);
    expect(pausas).toEqual([BITRIX_PAGE_DELAY_MS, BITRIX_PAGE_DELAY_MS]);
    expect(BITRIX_PAGE_DELAY_MS).toBeGreaterThan(0);
  });

  it('uma pagina unica nao pausa', async () => {
    const api = fakeBitrixList(10);
    let pausas = 0;

    await fetchAllBitrixPages<Deal>(api.fetchPage, undefined, {
      sleep: () => {
        pausas++;
        return Promise.resolve();
      },
    });

    expect(pausas).toBe(0);
  });
});
