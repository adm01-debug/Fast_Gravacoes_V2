import { describe, it, expect, beforeEach, vi } from 'vitest';

/**
 * `PackagingTaskDetail` so sabe que a espera veio do cancelamento porque o select
 * embute `jobs.status` e `jobs.cancel_reason`. Como `PackagingTaskWithJob.jobs` e
 * interface escrita a mao, apagar essas colunas do select nao quebra o `tsc`, e os
 * testes de tela mockam `usePackagingTask` inteiro: a tela voltaria calada a tratar
 * OS cancelada como defeito critico, convidando o coordenador a liberar pedido
 * morto. Estes casos prendem o select ao comportamento da tela.
 */

const selects: string[] = [];
const orders: Array<[string, { ascending: boolean }]> = [];

vi.mock('@/integrations/supabase/client', () => {
  const builder = {
    select: (s: string) => {
      selects.push(s);
      return builder;
    },
    order: (coluna: string, opcoes: { ascending: boolean }) => {
      orders.push([coluna, opcoes]);
      return builder;
    },
    eq: () => builder,
    in: () => builder,
    limit: () => Promise.resolve({ data: [], error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
  };
  return { supabase: { from: () => builder } };
});

import { packagingService } from './packagingService';

describe('packagingService — o select embute o status da OS', () => {
  beforeEach(() => {
    selects.length = 0;
    orders.length = 0;
  });

  it.each([
    ['getTask', () => packagingService.getTask('task-1')],
    ['listTasks', () => packagingService.listTasks()],
  ])('%s pede jobs.status e jobs.cancel_reason', async (_nome, chamar) => {
    await chamar();

    expect(selects).toHaveLength(1);
    const embutido = selects[0].match(/jobs:job_id \(([^)]*)/)?.[1] ?? '';
    expect(embutido, 'select sem o embed de jobs').not.toBe('');
    expect(embutido.split(',').map((coluna) => coluna.trim())).toEqual(
      expect.arrayContaining(['status', 'cancel_reason']),
    );
  });

  // E401: fila e trabalho, nao mural. A tarefa mais antiga tem de sair primeiro.
  it('listTasks entrega a tarefa mais antiga primeiro, com ordem estavel', async () => {
    await packagingService.listTasks();

    expect(orders[0]).toEqual(['created_at', { ascending: true }]);
    expect(orders[1]).toEqual(['id', { ascending: true }]);
  });
});