import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ExecutiveNorthStar } from './ExecutiveNorthStar';
import type { ExecutiveKPIs } from '@/features/analytics/hooks/useExecutiveDashboard';

vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));
vi.mock('@/components/autonomous/AutonomousEventLog', () => ({ AutonomousEventLog: () => null }));

// O card navega para /oee, entao precisa de um Router no teste.
const renderComRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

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
  it('aponta a técnica com mais OS e compara o OEE medido das máquinas', () => {
    renderComRouter(<ExecutiveNorthStar kpis={kpis()} />);

    expect(screen.getByText(/a técnica com mais OS é/)).toBeInTheDocument();
    expect(screen.getByText('Laser CO2')).toBeInTheDocument();
    // MAQ-01 é a primeira da lista mas tem o pior OEE: o card não pode
    // chamar de "melhor" a máquina errada.
    expect(screen.getByText('MAQ-01')).toBeInTheDocument();
    expect(screen.getByText('MAQ-02')).toBeInTheDocument();
    expect(screen.getAllByText(/40\.0%/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/80\.0%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/40\.0 p\.p\./)).toBeInTheDocument();
  });

  it('não inventa números: sem OEE medido, o card de comparação não aparece', () => {
    renderComRouter(<ExecutiveNorthStar kpis={kpis({ machinePerformance: [] })} />);

    expect(screen.queryByText('Onde está o ganho')).not.toBeInTheDocument();
    expect(screen.queryByText(/OEE de /)).not.toBeInTheDocument();
  });

  it('não promete tempo de ciclo quando nenhuma OS tem início e fim', () => {
    renderComRouter(<ExecutiveNorthStar kpis={kpis()} />);

    expect(screen.getByText(/Tempo de ciclo não medido/)).toBeInTheDocument();
    expect(screen.queryByText(/min,/)).not.toBeInTheDocument();
  });

  it('mostra o ciclo médio medido quando existe', () => {
    renderComRouter(<ExecutiveNorthStar kpis={kpis({ averageCycleTime: 45 })} />);

    expect(screen.getByText(/45 min/)).toBeInTheDocument();
    expect(screen.queryByText(/Tempo de ciclo não medido/)).not.toBeInTheDocument();
  });

  it('usa os números reais de qualidade e produção do período', () => {
    const { container } = renderComRouter(<ExecutiveNorthStar kpis={kpis()} />);
    // Numero e rotulo ficam em nos de texto separados no JSX.
    const texto = container.textContent ?? '';

    expect(screen.getByText('Qualidade no período')).toBeInTheDocument();
    expect(texto).toContain('Taxa de qualidade de 90.0%');
    expect(texto).toContain('100 peças perdidas em 10 OS concluídas');
    expect(texto).toContain('4 OS em andamento');
    expect(texto).toContain('900 peças produzidas');
  });

  it('não afirma ganho, previsão ou integridade que o sistema não mediu', () => {
    const { container } = renderComRouter(<ExecutiveNorthStar kpis={kpis()} />);
    const texto = container.textContent ?? '';

    expect(texto).not.toContain('4.2%');
    expect(texto).not.toContain('15% acima da média');
    expect(texto).not.toContain('100% dos processos');
  });
});
