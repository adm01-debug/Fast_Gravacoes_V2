// Cenario de OEE calculado a partir dos componentes que o periodo mediu.
// Um cenario troca UM componente pela meta escolhida e mantem os outros dois
// como estao. Nao existe multiplicador arbitrario: a conta e a propria
// definicao de OEE (disponibilidade x performance x qualidade).
export type OeeComponent = 'availability' | 'performance' | 'quality';

export interface OeeComponents {
  availability: number;
  performance: number;
  quality: number;
}

export const OEE_COMPONENTS: Array<{ id: OeeComponent; label: string }> = [
  { id: 'availability', label: 'Disponibilidade' },
  { id: 'performance', label: 'Performance' },
  { id: 'quality', label: 'Qualidade' },
];

export function componentValue(components: OeeComponents, component: OeeComponent): number {
  return components[component];
}

/** Componente que mais limita o OEE hoje (o de menor valor medido). */
export function weakestComponent(components: OeeComponents): OeeComponent {
  return OEE_COMPONENTS.reduce<OeeComponent>(
    (pior, atual) =>
      componentValue(components, atual.id) < componentValue(components, pior) ? atual.id : pior,
    OEE_COMPONENTS[0].id,
  );
}

/** Sem os tres componentes medidos e > 0 nao ha OEE para projetar. */
export function hasOeeBase(components: OeeComponents): boolean {
  return OEE_COMPONENTS.every(({ id }) => {
    const valor = componentValue(components, id);
    return Number.isFinite(valor) && valor > 0;
  });
}

/**
 * OEE projetado com `component` na meta `target` e os outros dois como medidos.
 * A meta e limitada entre o valor atual do componente e 100%, entao o cenario
 * nunca "melhora" OEE rebaixando um componente.
 */
export function projectOee(
  components: OeeComponents,
  component: OeeComponent,
  target: number,
): number | null {
  if (!hasOeeBase(components) || !Number.isFinite(target)) return null;
  const atual = componentValue(components, component);
  const alvo = Math.min(100, Math.max(atual, target));
  const [a, p, q] = OEE_COMPONENTS.map(({ id }) => (id === component ? alvo : componentValue(components, id)));
  return (a * p * q) / 10000;
}
