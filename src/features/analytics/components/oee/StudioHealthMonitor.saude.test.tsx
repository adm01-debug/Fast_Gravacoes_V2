import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StudioHealthMonitor } from './StudioHealthMonitor';
import type { StudioOEE } from '@/features/production';

function estudio(over: Partial<StudioOEE>): StudioOEE {
  return {
    studioId: 'laser',
    studioName: 'Studio Laser Precision',
    oee: 71.5,
    availability: 80,
    performance: 90,
    quality: 99,
    techniqueIds: ['laser'],
    healthScore: null,
    healthMetrics: null,
    maintenanceStatus: 'optimal',
    consumables: [],
    ...over,
  };
}

describe('StudioHealthMonitor - saude por falhas/MTBF (A.4.52)', () => {
  it('sem metrica de saude mostra "sem leitura" e nao repete o OEE', () => {
    render(<StudioHealthMonitor studios={[estudio({})]} />);
    expect(screen.getByText('Sem leitura de saúde')).toBeInTheDocument();
    expect(screen.getByText('Sem métrica de saúde calculada para as máquinas deste estúdio')).toBeInTheDocument();
    // O OEE continua aparecendo, mas em seu proprio badge
    expect(screen.getByText('OEE: 71.5%')).toBeInTheDocument();
    expect(screen.queryByText(/OEE real/)).not.toBeInTheDocument();
  });

  it('mostra a saude e o lastro (falhas, MTBF e MTTR)', () => {
    render(
      <StudioHealthMonitor
        studios={[
          estudio({
            healthScore: 75,
            healthMetrics: { equipamentos: 2, falhasCorretivas: 1, mtbfHoras: 12, mttrHoras: 2, manutencoes: 4 },
            maintenanceStatus: 'warning',
          }),
        ]}
      />,
    );
    expect(screen.getByText('Saúde: 75%')).toBeInTheDocument();
    expect(screen.getByText(/1 falha\(s\) corretiva\(s\)/)).toBeInTheDocument();
    expect(screen.getByText(/MTBF 12h/)).toBeInTheDocument();
    expect(screen.getByText(/MTTR 2h/)).toBeInTheDocument();
  });
});
