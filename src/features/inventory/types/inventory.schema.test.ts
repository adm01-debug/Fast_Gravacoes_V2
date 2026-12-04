import { describe, it, expect } from 'vitest';
import {
  inventoryItemFormSchema,
  toInventoryItemRow,
  INVENTORY_CATEGORIES,
} from './inventory.schema';

const valido = {
  name: 'Tinta plastisol branca',
  category: 'ink' as const,
  unit: 'kg',
  min_stock_level: 5,
  price_per_unit: 32.5,
  location: 'Prateleira A3',
  specification: 'diluir 10%',
};

describe('inventoryItemFormSchema (etapa 280)', () => {
  it('aceita um cadastro completo', () => {
    expect(inventoryItemFormSchema.safeParse(valido).success).toBe(true);
  });

  it('aceita os opcionais vazios', () => {
    const r = inventoryItemFormSchema.safeParse({ ...valido, location: '', specification: '' });
    expect(r.success).toBe(true);
  });

  it('recusa nome com menos de 2 letras e unidade vazia', () => {
    expect(inventoryItemFormSchema.safeParse({ ...valido, name: 'x' }).success).toBe(false);
    expect(inventoryItemFormSchema.safeParse({ ...valido, unit: '' }).success).toBe(false);
  });

  it('recusa minimo e preco negativos', () => {
    expect(inventoryItemFormSchema.safeParse({ ...valido, min_stock_level: -1 }).success).toBe(false);
    expect(inventoryItemFormSchema.safeParse({ ...valido, price_per_unit: -0.01 }).success).toBe(false);
  });

  it('campo numerico apagado (NaN) e recusado, nao tratado como zero', () => {
    const r = inventoryItemFormSchema.safeParse({ ...valido, min_stock_level: Number.NaN });
    expect(r.success).toBe(false);
  });

  it('recusa categoria fora da lista que a tela filtra', () => {
    expect(inventoryItemFormSchema.safeParse({ ...valido, category: 'inexistente' }).success).toBe(false);
    for (const c of INVENTORY_CATEGORIES) {
      expect(inventoryItemFormSchema.safeParse({ ...valido, category: c.value }).success).toBe(true);
    }
  });
});

describe('toInventoryItemRow', () => {
  it('apara texto, transforma opcional vazio em null e nao inclui saldo', () => {
    const linha = toInventoryItemRow({
      ...valido,
      name: '  Tinta  ',
      unit: ' kg ',
      location: '   ',
      specification: '  obs  ',
    });

    expect(linha).toEqual({
      name: 'Tinta',
      category: 'ink',
      unit: 'kg',
      min_stock_level: 5,
      price_per_unit: 32.5,
      location: null,
      specification: 'obs',
    });
    // O saldo vem das movimentacoes; o formulario nunca grava saldo.
    expect(linha).not.toHaveProperty('current_stock');
  });
});
