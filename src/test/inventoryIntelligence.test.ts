import { describe, it, expect } from 'vitest';
import { computeStockCoverage, isStockUrgent } from '../../supabase/functions/_shared/inventoryIntelligence';

describe('computeStockCoverage', () => {
  it('divide o saldo pelo consumo medio diario da janela', () => {
    const r = computeStockCoverage({ currentStock: 100, consumedInWindow: 150, windowDays: 30 });
    expect(r.dailyUsageAvg).toBe(5);
    expect(r.daysOfSupply).toBe(20);
  });

  it('sem consumo no periodo o prazo e null, nao zero', () => {
    const r = computeStockCoverage({ currentStock: 40, consumedInWindow: 0, windowDays: 30 });
    expect(r.daysOfSupply).toBeNull();
  });

  it('saldo zero com consumo da cobertura zero', () => {
    const r = computeStockCoverage({ currentStock: 0, consumedInWindow: 60, windowDays: 30 });
    expect(r.daysOfSupply).toBe(0);
  });

  it('arredonda para uma casa decimal', () => {
    const r = computeStockCoverage({ currentStock: 10, consumedInWindow: 30, windowDays: 30 });
    expect(r.daysOfSupply).toBe(10);
    const r2 = computeStockCoverage({ currentStock: 5, consumedInWindow: 30, windowDays: 30 });
    expect(r2.daysOfSupply).toBe(5);
  });
});

describe('isStockUrgent', () => {
  it('abaixo do minimo e urgente mesmo com cobertura longa', () => {
    expect(isStockUrgent({ currentStock: 1, minStockLevel: 10, daysOfSupply: 90 })).toBe(true);
  });

  it('cobertura de ate 7 dias e urgente', () => {
    expect(isStockUrgent({ currentStock: 50, minStockLevel: 10, daysOfSupply: 7 })).toBe(true);
    expect(isStockUrgent({ currentStock: 50, minStockLevel: 10, daysOfSupply: 7.1 })).toBe(false);
  });

  it('sem prazo medido e acima do minimo nao e urgente', () => {
    expect(isStockUrgent({ currentStock: 50, minStockLevel: 10, daysOfSupply: null })).toBe(false);
  });
});
