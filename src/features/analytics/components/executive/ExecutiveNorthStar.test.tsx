import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ExecutiveNorthStar } from './ExecutiveNorthStar';
import type { ExecutiveKPIs } from '@/features/analytics/hooks/useExecutiveDashboard';

vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));
vi.mock('@/components/autonomous/AutonomousEventLog', () => ({ AutonomousEventLog: () => null }));

const kpis = (over: Partial<ExecutiveKPIs> = {}): ExecutiveKPIs => ({
  totalJobsCompleted: 10,
  totalJobsInProgress: 4,
  totalPiecesProduced: 900,
  totalPiecesLost: 100,
  productionEfficiency: 90,
  averageCycleTime: 0,
  totalMachines: 5,
  activeMachines: 4,
  machineUtilization: 80,
  maintenanceCompleted: 2,
  maintenancePending: 3,
  averageDowntime: 0,
  qualityRate: 90,
  defectRate: 10,
  trends: { production: 0, efficiency: 0, quality: 0, utilization: 0 },
  productionTrend: [],
  efficiencyTrend: [],
  techniqueDistribution: [
    { technique: 'Laser CO2', count: 6, color: '#000' },
    { technique: 'Sublimação', count: 4, color: '#111' },
  ],
  topOperators: [],
  machinePerformance: [
    { machine: 'MAQ-01', utilization: 70, oee: 40 },
    { machine: 'MAQ-02', utilization: 90, oee: 80 },
    { machine: 'MAQ-03', utilization: 0, oee: null },
  ],
  ...over,
});

describe('ExecutiveNorthStar', () => {
  it('mostra a concentração real por técnica e o menor OEE medido', () => {
    render(<ExecutiveNorthStar kpis={kpis()} />);

    expect(screen.getByText(/Laser CO2/)).toBeInTheDocument();
    expect(screen.getByText(/6 jobs/)).toBeInTheDocument();
    expect(screen.getByText(/60% do período/)).toBeInTheDocument();
    expect(screen.getByText(/MAQ-01/)).toBeInTheDocument();
    expect(screen.getByText(/40\.0%/)).toBeInTheDocument();
  });

  it('não inventa números: sem OEE medido, diz que não há medição', () => {
    render(<ExecutiveNorthStar kpis={kpis({ machinePerformance: [] })} />);

    expect(screen.getByText(/Nenhuma máquina tem OEE medido/)).toBeInTheDocument();
  });

  it('não promete tempo de ciclo quando nenhuma OS tem início e fim', () => {
    render(<ExecutiveNorthStar kpis={kpis()} />);

    expect(screen.getByText(/tempo de ciclo não medido/)).toBeInTheDocument();
    expect(screen.queryByText(/min por OS/)).not.toBeInTheDocument();
  });

  it('mostra o ciclo médio medido quando existe', () => {
    render(<ExecutiveNorthStar kpis={kpis({ averageCycleTime: 45 })} />);

    expect(screen.getByText(/45 min por OS/)).toBeInTheDocument();
  });

  it('usa os números reais de qualidade e manutenção do período', () => {
    render(<ExecutiveNorthStar kpis={kpis()} />);

    expect(screen.getByText(/900 peças boas/)).toBeInTheDocument();
    expect(screen.getByText(/100 perdidas/)).toBeInTheDocument();
    expect(screen.getByText(/2 manutenção\(ões\) concluída\(s\)/)).toBeInTheDocument();
    expect(screen.getByText(/3 pendente\(s\)/)).toBeInTheDocument();
  });

  it('não afirma ganho, previsão ou integridade que o sistema não mediu', () => {
    const { container } = render(<ExecutiveNorthStar kpis={kpis()} />);
    const texto = container.textContent ?? '';

    expect(texto).not.toContain('4.2%');
    expect(texto).not.toContain('15% acima da média');
    expect(texto).not.toContain('100% dos processos');
    expect(texto).not.toContain('11/10');
    expect(texto).not.toContain('próximas 48h');
  });
});