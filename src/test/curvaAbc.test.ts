import { describe, it, expect } from 'vitest';
import { calcularCurvaAbc, classificarAbc } from '@/features/inventory/utils/curvaAbc';
import type { InventoryItem, InventoryMovement } from '@/features/inventory/hooks/useInventory';

const AGORA = new Date('2026-12-06T12:00:00Z');

function item(over: Partial<InventoryItem>): InventoryItem {
  return {
    id: 'x', name: 'item', category: 'other', current_stock: 0, unit: 'un',
    min_stock_level: 0, location: null, specification: null, price_per_unit: 1,
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    ...over,
  };
}

function saida(item_id: string, quantity: number, diasAtras = 1): InventoryMovement {
  return {
    id: `${item_id}-${diasAtras}-${quantity}`, item_id, user_id: null, type: 'OUT',
    quantity, reason: null, from_location: null, to_location: null, job_id: null,
    created_at: new Date(AGORA.getTime() - diasAtras * 86_400_000).toISOString(),
  };
}

describe('curva ABC de estoque', () => {
  it('classifica os cortes de Pareto em 80% e 95%', () => {
    expect(classificarAbc(10)).toBe('A');
    expect(classificarAbc(80)).toBe('A');
    expect(classificarAbc(80.1)).toBe('B');
    expect(classificarAbc(95)).toBe('B');
    expect(classificarAbc(95.1)).toBe('C');
  });

  it('ordena por valor consumido e acumula o percentual', () => {
    const items = [
      item({ id: 'a', name: 'Tinta preta', price_per_unit: 100 }),
      item({ id: 'b', name: 'Solvente', price_per_unit: 10 }),
      item({ id: 'c', name: 'Pano', price_per_unit: 1 }),
    ];
    const movs = [saida('a', 8), saida('b', 15), saida('c', 50)];

    const r = calcularCurvaAbc(items, movs, { agora: AGORA });

    expect(r.linhas.map((l) => l.itemId)).toEqual(['a', 'b', 'c']);
    expect(r.linhas[0].valorConsumido).toBe(800);
    expect(r.linhas[0].percentualAcumulado).toBeCloseTo(80, 5);
    expect(r.linhas[1].percentualAcumulado).toBeCloseTo(95, 5);
    expect(r.linhas.map((l) => l.classe)).toEqual(['A', 'B', 'C']);
    expect(r.totalValorConsumido).toBe(1000);
    expect(r.porClasse.A.itens).toBe(1);
    expect(r.porClasse.B.itens).toBe(1);
    expect(r.porClasse.C.itens).toBe(1);
  });

  it('item sem saída no período entra como C e nao some da lista', () => {
    const items = [
      item({ id: 'a', name: 'Tinta', price_per_unit: 10, current_stock: 5 }),
      item({ id: 'z', name: 'Parado', price_per_unit: 99, current_stock: 3 }),
    ];
    const r = calcularCurvaAbc(items, [saida('a', 20)], { agora: AGORA });

    const parado = r.linhas.find((l) => l.itemId === 'z');
    expect(parado).toBeDefined();
    expect(parado!.classe).toBe('C');
    expect(parado!.valorConsumido).toBe(0);
    expect(parado!.coberturaDias).toBeNull();
  });

  it('ignora OUT fora do periodo, entradas e itens desativados', () => {
    const items = [
      item({ id: 'a', name: 'Tinta', price_per_unit: 10 }),
      item({ id: 'b', name: 'Antigo', price_per_unit: 10, is_active: false }),
      item({ id: 'c', name: 'So entra', price_per_unit: 10 }),
    ];
    const movs = [
      saida('a', 5, 10),
      saida('a', 100, 200),
      { ...saida('c', 50, 1), type: 'IN' as const },
      saida('b', 50, 1),
    ];

    const r = calcularCurvaAbc(items, movs, { agora: AGORA, dias: 90 });

    expect(r.linhas.map((l) => l.itemId)).toEqual(['a', 'c']);
    expect(r.linhas[0].quantidadeConsumida).toBe(5);
    expect(r.linhas.find((l) => l.itemId === 'c')!.quantidadeConsumida).toBe(0);
  });

  it('calcula cobertura em dias no ritmo do periodo', () => {
    const items = [item({ id: 'a', name: 'Tinta', price_per_unit: 1, current_stock: 30 })];
    const r = calcularCurvaAbc(items, [saida('a', 90, 5)], { agora: AGORA, dias: 90 });
    // 90 unidades em 90 dias = 1/dia; 30 em estoque = 30 dias de cobertura.
    expect(r.linhas[0].coberturaDias).toBeCloseTo(30, 5);
  });

  it('sinaliza periodo sem nenhuma saida em vez de dividir por zero', () => {
    const items = [item({ id: 'a', name: 'Tinta', price_per_unit: 10 })];
    const r = calcularCurvaAbc(items, [], { agora: AGORA });
    expect(r.semConsumo).toBe(true);
    expect(r.totalValorConsumido).toBe(0);
    expect(r.linhas[0].percentual).toBe(0);
    expect(r.linhas[0].classe).toBe('C');
  });
});
