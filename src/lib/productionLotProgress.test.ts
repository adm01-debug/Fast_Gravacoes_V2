import { describe, it, expect, vi, beforeEach } from 'vitest';

const estado = vi.hoisted(() => ({
  lotes: [] as Array<{ id: string; quantity: number | null }>,
  erroSelect: null as unknown,
  updates: [] as Array<{ id: string; produced_quantity: number }>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const filtros: Array<[string, unknown]> = [];
      const builder: Record<string, unknown> = {};
      builder.select = () => builder;
      builder.update = (vals: Record<string, unknown>) => {
        builder.__vals = vals;
        return builder;
      };
      builder.eq = (col: string, val: unknown) => {
        filtros.push([col, val]);
        return builder;
      };
      builder.is = () => builder;
      builder.then = (resolve: (r: unknown) => unknown) => {
        if (builder.__vals) {
          const alvo = filtros.find(([c]) => c === 'id');
          estado.updates.push({ id: String(alvo?.[1]), ...(builder.__vals as { produced_quantity: number }) });
          return Promise.resolve({ error: null }).then(resolve);
        }
        return Promise.resolve({ data: estado.lotes, error: estado.erroSelect }).then(resolve);
      };
      return builder;
    },
  },
}));

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), info: vi.fn() } }));

import { atualizarLotesDaOS } from './productionLotProgress';

describe('atualizarLotesDaOS (A.6.28/A.6.29)', () => {
  beforeEach(() => {
    estado.lotes = [];
    estado.erroSelect = null;
    estado.updates = [];
  });

  it('grava o produzido no unico lote da OS', async () => {
    estado.lotes = [{ id: 'lote-1', quantity: 500 }];
    await expect(atualizarLotesDaOS('os-1', 480)).resolves.toBe(true);
    expect(estado.updates).toEqual([{ id: 'lote-1', produced_quantity: 480 }]);
  });

  it('nao passa do tamanho do lote', async () => {
    estado.lotes = [{ id: 'lote-1', quantity: 300 }];
    await atualizarLotesDaOS('os-1', 420);
    expect(estado.updates).toEqual([{ id: 'lote-1', produced_quantity: 300 }]);
  });

  it('nao mexe quando a OS tem mais de um lote (nao da para dividir sem inventar)', async () => {
    estado.lotes = [
      { id: 'a', quantity: 100 },
      { id: 'b', quantity: 100 },
    ];
    await expect(atualizarLotesDaOS('os-1', 150)).resolves.toBe(false);
    expect(estado.updates).toEqual([]);
  });

  it('nao mexe sem lote vinculado nem com quantidade zerada', async () => {
    estado.lotes = [];
    await expect(atualizarLotesDaOS('os-1', 100)).resolves.toBe(false);
    estado.lotes = [{ id: 'lote-1', quantity: 100 }];
    await expect(atualizarLotesDaOS('os-1', 0)).resolves.toBe(false);
    expect(estado.updates).toEqual([]);
  });

  it('nao propaga erro de banco (a producao ja foi gravada)', async () => {
    estado.erroSelect = new Error('boom');
    await expect(atualizarLotesDaOS('os-1', 100)).resolves.toBe(false);
  });
});
