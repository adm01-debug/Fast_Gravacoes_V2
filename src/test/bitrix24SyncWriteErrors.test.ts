// @vitest-environment node
// (o jsdom troca o TextEncoder global e o esbuild usado abaixo recusa rodar nele)
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { transformWithEsbuild } from 'vite';

// `supabase/functions/bitrix24-sync/index.ts` e uma Edge Function Deno: importa
// via URL (deno.land), le `Deno.env` no topo e chama `serve()` ao carregar, logo
// nao pode ser importada direto no vitest. Para testar a logica REAL (e nao uma
// copia que envelhece), o harness recorta o texto das funcoes de interesse e as
// avalia com dependencias falsas. Mesma ideia do src/test/cspSync.test.ts, que
// tambem le o arquivo de producao como fonte de verdade.
const root = path.resolve(__dirname, '../..');
const SRC = readFileSync(path.join(root, 'supabase/functions/bitrix24-sync/index.ts'), 'utf8');
// Paginacao vive em modulo proprio, importado por `index.ts` via URL Deno.
const PAGINATION_SRC = readFileSync(path.join(root, 'supabase/functions/bitrix24-sync/pagination.ts'), 'utf8');
// O harness roda num Function classico, que nao aceita ESM: so as funcoes de
// topo usadas por `pullFromBitrix` sao recortadas (tipagens ficam de fora).
const PAGINATION = ['toFiniteNumber', 'fetchAllBitrixPages', 'derivePullStatus', 'resumeStartFromDetails']
  .map(name => {
    const header = new RegExp(`^(?:export )?(?:async )?function ${name}[<(]`, 'm').exec(PAGINATION_SRC);
    if (!header) throw new Error(`funcao ${name} nao encontrada em pagination.ts`);
    const sigStart = PAGINATION_SRC.lastIndexOf('\n', header.index) + 1;
    // O corpo comeca no ultimo `{` antes do fim da assinatura — valores padrao
    // como `options = {}` tambem tem chave, por isso nao vale o primeiro.
    const bodyStart = PAGINATION_SRC.indexOf(') {', header.index);
    const braceStart = PAGINATION_SRC.lastIndexOf('{', bodyStart);
    let depth = 0;
    let i = braceStart;
    for (; i < PAGINATION_SRC.length; i++) {
      if (PAGINATION_SRC[i] === '{') depth++;
      else if (PAGINATION_SRC[i] === '}' && --depth === 0) break;
    }
    return PAGINATION_SRC.slice(sigStart, i + 1)
      .replace(/^export /, '')
      .replace(/<T>/g, '')
      .replace(/: Promise<T\[\]>/, '');
  })
  .join('\n\n');

/** Recorta a declaracao completa de uma funcao de topo por contagem de chaves. */
function fnSource(name: string): string {
  const header = new RegExp(`(?:export )?(?:async )?function ${name}\\(`, 'm').exec(SRC);
  // `export` nao se aplica em `index.ts`: nao ha declaracao a pular.
  if (!header) throw new Error(`funcao ${name} nao encontrada em bitrix24-sync/index.ts`);
  const start = header.index;  let i = SRC.indexOf('{', start);
  let depth = 0;
  for (; i < SRC.length; i++) {
    if (SRC[i] === '{') depth++;
    else if (SRC[i] === '}' && --depth === 0) return SRC.slice(start, i + 1);
  }
  throw new Error(`fim da funcao ${name} nao encontrado`);
}

interface WriteOutcome {
  error: { message: string } | null;
}

interface Harness {
  pullFromBitrix: (supabase: unknown) => Promise<{ synced: string[]; errors: string[]; total: number }>;
  handleBitrixWebhook: (
    payload: unknown,
    supabase: unknown,
  ) => Promise<{ created?: string; updated?: string; error?: string }>;
}

let build: (deps: { deals: unknown[]; deal: unknown }) => Harness;

beforeAll(async () => {
  const ts = [
    'getMappedValueDynamic',
    'toDateOnly',
    'normalizeTechniqueDynamic',
    'normalizePriorityDynamic',
    'loadPullResumeStart',
    'pullFromBitrix',
    'handleBitrixWebhook',
  ]
    .map(fnSource)
    .join('\n\n');

  // Paginacao tambem vem do arquivo real; o esbuild apaga as anotacoes.
  // Constantes de topo que as funcoes recortadas leem.
  const paginationTs = `const BITRIX_MAX_PAGES = 40;\nconst BITRIX_PAGE_DELAY_MS = 250;\nconst defaultSleep = (ms) => new Promise(r => setTimeout(r, ms));\n${PAGINATION}`;
  const { code } = await transformWithEsbuild(`${paginationTs}\n\n${ts}`, 'bitrix24-sync-harness.ts', {
    loader: 'ts',
  });

  build = new Function(
    'deps',
    `const loadMappingsFromDB = async () => ({
       stageToStatus: {}, statusToStage: {}, fieldMapping: {}, techniqueMapping: {}, priorityMapping: {},
     });
     const callBitrix = async (method) =>
       method === 'crm.deal.list' ? { result: deps.deals } : { result: deps.deal };
     ${code}
     return { pullFromBitrix, handleBitrixWebhook };`,
  ) as typeof build;
});

/** Cliente Supabase falso: `insert`/`update` em `jobs` devolvem o que o teste manda. */
function fakeSupabase(opts: { existingJob: { id: string; status: string } | null; write: WriteOutcome }) {
  return {
    from() {
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: opts.existingJob, error: null }) }),
        }),
        insert: async () => opts.write,
        update: () => ({ eq: async () => opts.write }),
      };
    },
  };
}

const DEAL = { ID: '42', TITLE: 'Negocio 42', STAGE_ID: 'NEW' };

describe('bitrix24-sync nao conta gravacao falhada como sincronizada', () => {
  it('pull: insert com erro vai para errors, nao para synced', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { pullFromBitrix } = build({ deals: [DEAL], deal: DEAL });

    const result = await pullFromBitrix(
      fakeSupabase({ existingJob: null, write: { error: { message: 'quantity invalida' } } }),
    );

    erro.mockRestore();
    expect(result.synced).toEqual([]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('quantity invalida');
  });

  it('pull: update com erro vai para errors, nao para synced', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { pullFromBitrix } = build({ deals: [DEAL], deal: DEAL });

    const result = await pullFromBitrix(
      fakeSupabase({
        existingJob: { id: 'job-1', status: 'production' },
        write: { error: { message: 'status recusado pela RLS' } },
      }),
    );

    erro.mockRestore();
    expect(result.synced).toEqual([]);
    expect(result.errors[0]).toContain('status recusado pela RLS');
  });

  it('pull: um negocio invalido nao interrompe a importacao dos outros', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const deals = [DEAL, { ID: '43', TITLE: 'Negocio 43', STAGE_ID: 'NEW' }];
    const { pullFromBitrix } = build({ deals, deal: DEAL });

    let chamadas = 0;
    const supabase = {
      from() {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
          insert: async () => (++chamadas === 1 ? { error: { message: 'quantity invalida' } } : { error: null }),
          update: () => ({ eq: async () => ({ error: null }) }),
        };
      },
    };

    const result = await pullFromBitrix(supabase);

    erro.mockRestore();
    expect(chamadas).toBe(2);
    expect(result.synced).toEqual(['BTX-43']);
    expect(result.errors).toHaveLength(1);
    expect(result.total).toBe(2);
  });

  it('pull: gravacao sem erro continua contando como sincronizada', async () => {
    const { pullFromBitrix } = build({ deals: [DEAL], deal: DEAL });

    const result = await pullFromBitrix(fakeSupabase({ existingJob: null, write: { error: null } }));

    expect(result.synced).toEqual(['BTX-42']);
    expect(result.errors).toEqual([]);
  });

  it('webhook: insert com erro devolve { error } para o historico cair em error', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { handleBitrixWebhook } = build({ deals: [DEAL], deal: DEAL });

    const result = await handleBitrixWebhook(
      { event: 'ONCRMDEALADD', data: { FIELDS: { ID: '42' } } },
      fakeSupabase({ existingJob: null, write: { error: { message: 'insert recusado' } } }),
    );

    erro.mockRestore();
    expect(result.created).toBeUndefined();
    expect(result.error).toContain('insert recusado');
  });

  it('webhook: update com erro devolve { error }', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { handleBitrixWebhook } = build({ deals: [DEAL], deal: DEAL });

    const result = await handleBitrixWebhook(
      { event: 'ONCRMDEALUPDATE', data: { FIELDS: { ID: '42' } } },
      fakeSupabase({
        existingJob: { id: 'job-1', status: 'queue' },
        write: { error: { message: 'update recusado' } },
      }),
    );

    erro.mockRestore();
    expect(result.updated).toBeUndefined();
    expect(result.error).toContain('update recusado');
  });

  it('webhook: gravacao sem erro continua devolvendo created/updated', async () => {
    const { handleBitrixWebhook } = build({ deals: [DEAL], deal: DEAL });

    const criado = await handleBitrixWebhook(
      { event: 'ONCRMDEALADD', data: { FIELDS: { ID: '42' } } },
      fakeSupabase({ existingJob: null, write: { error: null } }),
    );
    const atualizado = await handleBitrixWebhook(
      { event: 'ONCRMDEALUPDATE', data: { FIELDS: { ID: '42' } } },
      fakeSupabase({ existingJob: { id: 'job-1', status: 'queue' }, write: { error: null } }),
    );

    expect(criado.created).toBe('BTX-42');
    expect(criado.error).toBeUndefined();
    expect(atualizado.updated).toBe('BTX-42');
    expect(atualizado.error).toBeUndefined();
  });
});
