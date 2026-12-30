import { describe, it, expect } from 'vitest';
import { largestLoss, oeeLosses } from './oeeLosses';

const medido = {
  overallAvailability: 80,
  overallPerformance: 90,
  overallQuality: 95,
  availabilityLosses: 20,
  performanceLosses: 15,
  qualityLosses: 5,
};

describe('perdas do OEE', () => {
  it('usa as perdas que o hook mediu e soma o total', () => {
    expect(oeeLosses(medido)).toEqual({ availability: 20, performance: 15, quality: 5, total: 40 });
  });

  it('deriva a perda do componente quando o hook nao mandou o campo', () => {
    const soComponentes = {
      overallAvailability: 80,
      overallPerformance: 90,
      overallQuality: 95,
    };
    expect(oeeLosses(soComponentes).total).toBe(35);
  });

  it('aponta a maior perda e nao aponta nada sem perda medida', () => {
    expect(largestLoss(oeeLosses(medido))).toBe('availability');
    expect(largestLoss(oeeLosses({ ...medido, qualityLosses: 50, availabilityLosses: 1, performanceLosses: 1 }))).toBe('quality');
    expect(largestLoss(oeeLosses({ overallAvailability: 0, overallPerformance: 0, overallQuality: 0, availabilityLosses: 0, performanceLosses: 0, qualityLosses: 0 }))).toBeNull();
  });
});
