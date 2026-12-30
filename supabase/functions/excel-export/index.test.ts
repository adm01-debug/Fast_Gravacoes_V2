import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  COLUNAS_PERMITIDAS,
  colunaDeOrdem,
  colunasValidas,
  lerEmPaginas,
  lerFiltros,
  TETO_DE_LINHAS,
} from './consulta.ts';

Deno.test('toda tabela exportavel tem id e a coluna de ordem na lista', () => {
  for (const [tabela, colunas] of Object.entries(COLUNAS_PERMITIDAS)) {
    assertEquals([tabela, colunas.includes('id')], [tabela, true]);
    assertEquals([tabela, colunas.includes(colunaDeOrdem(tabela))], [tabela, true]);
  }
});

Deno.test('coluna fora da lista, relacao embutida e tipo errado sao recusados', () => {
  assertEquals(colunasValidas('jobs', ['id', 'client']), true);
  assertEquals(colunasValidas('jobs', ['id', 'segredo']), false);
  assertEquals(colunasValidas('jobs', ['*', 'user_roles(role)']), false);
  assertEquals(colunasValidas('jobs', 'id'), false);
});

Deno.test('filtros: igualdade e lista passam; coluna alheia e objeto nao', () => {
  assertEquals(lerFiltros('jobs', { status: ['queue', 'ready'], priority: 'high' }), [
    ['status', ['queue', 'ready']],
    ['priority', 'high'],
  ]);
  assertEquals(lerFiltros('jobs', undefined), []);
  assertEquals(lerFiltros('jobs', { segredo: 'x' }), null);
  assertEquals(lerFiltros('jobs', { status: { neq: 'x' } }), null);
  assertEquals(lerFiltros('jobs', { status: [null] }), null);
  assertEquals(lerFiltros('jobs', 'status'), null);
});

/** Banco falso que, como o PostgREST, devolve no maximo 1000 linhas por pedido. */
const banco = (total: number) => (de: number, ate: number) =>
  Promise.resolve({
    data: Array.from({ length: Math.max(0, Math.min(ate + 1, total, de + 1000) - de) }, (_, i) => ({ id: de + i })),
    error: null,
  });

Deno.test('le alem das 1000 linhas do max_rows', async () => {
  const { linhas, cortado } = await lerEmPaginas(banco(2500));
  assertEquals([linhas.length, cortado], [2500, false]);
});

Deno.test('exatamente o teto nao conta como corte; uma linha a mais conta', async () => {
  const noTeto = await lerEmPaginas(banco(TETO_DE_LINHAS));
  assertEquals([noTeto.linhas.length, noTeto.cortado], [TETO_DE_LINHAS, false]);
  const acima = await lerEmPaginas(banco(TETO_DE_LINHAS + 1));
  assertEquals([acima.linhas.length, acima.cortado], [TETO_DE_LINHAS, true]);
});
