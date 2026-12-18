import { describe, it, expect } from 'vitest';
import { extrairConsumiveis, niveisDeConsumiveis, normalizarNome } from './studioConsumables';

describe('studioConsumables', () => {
  it('casa consumível da ficha com o item de estoque pelo id', () => {
    const niveis = niveisDeConsumiveis(
      [{ id: 'i1', name: 'Tinta UV branca', quantity: '50 ml' }],
      [{ id: 'i1', name: 'Tinta UV branca', current_stock: 6, min_stock_level: 10 }],
    );
    expect(niveis).toHaveLength(1);
    expect(niveis[0].level).toBe(60);
  });

  it('casa pelo nome sem acento e sem caixa', () => {
    const niveis = niveisDeConsumiveis(
      [{ name: 'Acetato Transparente' }],
      [{ id: 'i2', name: 'acetato transparente', current_stock: 0, min_stock_level: 5 }],
    );
    expect(niveis[0].level).toBe(0);
  });

  it('não repete o mesmo item vindo de fichas diferentes', () => {
    const niveis = niveisDeConsumiveis(
      [{ id: 'i1' }, { id: 'i1' }],
      [{ id: 'i1', name: 'Solvente', current_stock: 3, min_stock_level: 3 }],
    );
    expect(niveis).toHaveLength(1);
  });

  it('consome JSON livre sem quebrar e ordena o mais baixo primeiro', () => {
    const consumiveis = extrairConsumiveis([{ id: 'a', quantity: '1' }, 'lixo', null, { id: 'b' }] as unknown as never);
    expect(consumiveis).toHaveLength(2);

    const niveis = niveisDeConsumiveis(consumiveis, [
      { id: 'a', name: 'A', current_stock: 50, min_stock_level: 10 },
      { id: 'b', name: 'B', current_stock: 2, min_stock_level: 10 },
    ]);
    expect(niveis.map((n) => n.name)).toEqual(['B', 'A']);
  });

  it('ignora consumível que não existe no estoque', () => {
    expect(niveisDeConsumiveis([{ id: 'x', name: 'Nada' }], [])).toEqual([]);
  });

  it('normaliza nome para comparação', () => {
    expect(normalizarNome('  Tinta   UV Ção ')).toBe('tinta uv cao');
  });
});
