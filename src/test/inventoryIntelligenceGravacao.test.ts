// @vitest-environment node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `calculate-inventory-intelligence` gravava com upsert parcial: o Postgres
 * recusava o INSERT por `name` nulo (23502) e consumo medio e cobertura nunca
 * chegavam ao banco. Aqui o handler real roda contra um banco em memoria que
 * repete as regras de producao de `inventory_items`.
 */
type Linha = Record<string, unknown>;

let itens: Linha[];
let saidas: Linha[];
let erroDeUpdate: { code: string } | null;

/**
 * Repete a regra de producao: o upsert parcial daria 23502 (`name` NOT NULL),
 * por isso a funcao grava com UPDATE do id, que so mexe nas colunas enviadas.
 */
function gravar(alvo: Linha, valores: Linha) {
  Object.assign(alvo, valores);
  const media = Number(alvo.daily_usage_avg);
  alvo.days_of_supply = media > 0 ? Math.floor(Number(alvo.current_stock) / media) : 999;
  return null;
}

const cliente = {
  auth: { getUser: async () => ({ data: { user: null } }) },
  from(tabela: string) {
    if (tabela === 'inventory_movements') {
      return { select: () => ({ eq: () => ({ gte: async () => ({ data: saidas, error: null }) }) }) };
    }
    return {
      // .select() cru e .select().eq().gte() precisam ser aguardaveis.
      select: () => {
        const resultado = { data: itens.map((i) => ({ ...i })), error: null };
        const cadeia = {
          eq: () => cadeia,
          gte: () => cadeia,
          then: (ok: (v: typeof resultado) => unknown, falha?: (e: unknown) => unknown) =>
            Promise.resolve(resultado).then(ok, falha),
        };
        return cadeia;
      },
      // Nenhum caminho pode cair no upsert parcial: era ele que dava 23502 com
      // `name` nulo e deixava consumo medio e cobertura fora do banco.
      upsert: async () => ({ error: { code: '23502' } }),
      update: (valores: Linha) => ({
        eq: async (_coluna: string, id: string) => {
          if (erroDeUpdate) return { error: erroDeUpdate };
          const alvo = itens.find((i) => i.id === id);
          return { error: alvo ? gravar(alvo, valores) : null };
        },
      }),
    };
  },
};

const env: Record<string, string> = {
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_URL: 'http://supabase.local',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role',
  CRON_SECRET: 'segredo-cron',
};

/** Carrega a edge function (Deno) com `serve` e `createClient` simulados. */
function carregarHandler(): (req: Request) => Promise<Response> {
  let handler: ((req: Request) => Promise<Response>) | undefined;
  const cache = new Map<string, Record<string, unknown>>();

  const carregar = (arquivo: string): Record<string, unknown> => {
    const pronto = cache.get(arquivo);
    if (pronto) return pronto;
    const exports: Record<string, unknown> = {};
    cache.set(arquivo, exports);
    const { outputText } = ts.transpileModule(readFileSync(arquivo, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const require = (spec: string) => {
      if (spec.startsWith('.')) return carregar(resolve(dirname(arquivo), spec));
      if (spec.includes('/http/server.ts')) return { serve: (h: typeof handler) => (handler = h) };
      if (spec.startsWith('npm:@supabase/supabase-js')) return { createClient: () => cliente };
      throw new Error(`import sem simulacao: ${spec}`);
    };
    new Function('require', 'exports', 'Deno', outputText)(require, exports, {
      env: { get: (nome: string) => env[nome] },
      serve: (h: typeof handler) => (handler = h),
    });
    return exports;
  };

  carregar(resolve(__dirname, '../../supabase/functions/calculate-inventory-intelligence/index.ts'));
  return handler!;
}

function ultimoErroTexto(): string | null {
  try { return readFileSync('/tmp/xxx-erro.txt', 'utf8'); } catch { return null; }
}

const chamarPeloCron = () =>
  carregarHandler()(
    new Request('http://edge.local/calculate-inventory-intelligence', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET, authorization: `Bearer ${env.CRON_SECRET}` },
    }),
  );

const item = (id: string, name: string, current_stock: number): Linha => ({
  id,
  name,
  category: 'tintas',
  unit: 'kg',
  current_stock,
  daily_usage_avg: 0,
  days_of_supply: 0,
});

describe('calculate-inventory-intelligence — gravacao', () => {
  beforeEach(() => {
    itens = [item('a', 'Tinta azul', 100), item('b', 'Tinta preta', 40)];
    saidas = [{ item_id: 'a', quantity: 9, type: 'OUT' }];
    erroDeUpdate = null;
  });

  it('grava consumo medio e cobertura sem tocar no restante do item', async () => {
    const res = await chamarPeloCron();

    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, processedItems: 2 });
    // 9 em 30 dias = 0,3/dia; 100 / 0,3 = 333,3 dias, gravado em coluna integer.
    expect(itens[0]).toMatchObject({
      name: 'Tinta azul',
      category: 'tintas',
      unit: 'kg',
      current_stock: 100,
      daily_usage_avg: 0.3,
      days_of_supply: 333,
    });
    expect(itens[1]).toMatchObject({ name: 'Tinta preta', daily_usage_avg: 0, days_of_supply: 999 });
  });

  it('responde 500 quando a gravacao falha', async () => {
    erroDeUpdate = { code: '42501' };

    const res = await chamarPeloCron();

    expect(res.status).toBe(500);
  });
});
