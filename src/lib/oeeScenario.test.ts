import { describe, it, expect } from 'vitest';
import { hasOeeBase, projectOee, weakestComponent } from './oeeScenario';

const medido = { availability: 80, performance: 90, quality: 95 };

describe('cenario de OEE por componente', () => {
  it('aponta o componente que mais limita', () => {
    expect(weakestComponent(medido)).toBe('availability');
    expect(weakestComponent({ availability: 95, performance: 70, quality: 99 })).toBe('performance');
  });

  it('projeta OEE pela definicao A x P x Q com a meta no componente escolhido', () => {
    // 100 x 90 x 95 / 10000
    expect(projectOee(medido, 'availability', 100)).toBeCloseTo(85.5, 5);
    // 80 x 90 x 100 / 10000
    expect(projectOee(medido, 'quality', 100)).toBeCloseTo(72, 5);
  });

  it('nao deixa o cenario rebaixar um componente nem passar de 100%', () => {
    expect(projectOee(medido, 'availability', 50)).toBeCloseTo(68.4, 5);
    expect(projectOee(medido, 'availability', 150)).toBeCloseTo(85.5, 5);
  });

  it('sem os tres componentes medidos nao existe projecao', () => {
    const semQualidade = { availability: 80, performance: 90, quality: 0 };
    expect(hasOeeBase(semQualidade)).toBe(false);
    expect(projectOee(semQualidade, 'availability', 100)).toBeNull();
  });
});
