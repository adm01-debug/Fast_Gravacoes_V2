import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import type { BIJob, BIMetrics } from './types';

const navigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ search: '' }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_chave: string, padrao?: string) => padrao ?? _chave }),
}));

// Recharts nao renderiza em jsdom (sem layout): basta um stub por export usado.
vi.mock('@/lib/recharts', () => {
  const Stub = ({ children }: React.PropsWithChildren) => <div>{children}</div>;
  return {
    AreaChart: Stub, Area: Stub, PieChart: Stub, Pie: Stub, Cell: Stub,
    XAxis: Stub, YAxis: Stub, CartesianGrid: Stub, Tooltip: Stub,
    ResponsiveContainer: Stub, RadarChart: Stub, PolarGrid: Stub,
    PolarAngleAxis: Stub, Radar: Stub, Legend: Stub,
  };
});

vi.mock('@/lib/lazyWithRetry', () => ({ lazyWithRetry: () => () => null }));
vi.mock('./BIPredictiveROI', () => ({ BIPredictiveROI: () => null }));
vi.mock('./drilldown/DrillDownDialog', () => ({ DrillDownDialog: () => null }));
vi.mock('@/hooks/useABCCosts', () => ({ useABCCosts: () => ({ averageUnitCost: 2 }) }));
vi.mock('@/features/production', () => ({ useOperatorProductivity: () => ({ operators: [] }) }));
vi.mock('@/features/maintenance/hooks/useTPM', () => ({ useTPM: () => ({ stats: {} }) }));

const handleExport = vi.fn();
vi.mock('@/features/admin', () => ({ useBIExport: () => ({ handleExport, isExporting: false }) }));

import { FuturisticBI } from './FuturisticBI';

const job = (over: Partial<BIJob>): BIJob => ({
  id: 'id-base',
  order_number: 'OS-000',
  status: 'finished',
  efficiency: '95%',
  quantity: 10,
  produced_quantity: 10,
  lost_pieces: 0,
  machine_id: 'maq-1',
  operator_id: 'op-1',
  technique_id: 'tec-1',
  ...over,
} as BIJob);

// Tres atrasados, um por balde de causa raiz.
const semMaquina = job({ id: 'atraso-sem-maquina', order_number: 'OS-101', status: 'delayed', machine_id: null });
const comRefugo = job({ id: 'atraso-refugo', order_number: 'OS-102', status: 'delayed', lost_pieces: 4 });
const semResponsavel = job({ id: 'atraso-sem-op', order_number: 'OS-103', status: 'delayed', operator_id: null });

const biMetrics = {
  totalJobs: 4,
  completedJobs: 1,
  delayedJobs: 3,
  totalPieces: 40,
  completedPieces: 10,
  lostPieces: 4,
  avgEfficiency: '95%',
  statusDistribution: [{ name: 'Atrasados', value: 3, color: '#f00' }],
  dailyTrend: [{ date: '01/12', fullDate: '01 dez', produced: 10, jobs: 1, lost: 4, efficiency: 60 }],
  lossImpact: 60,
  machineUtilization: [{ machine: 'M-1', technique: 'Laser', value: 50, totalJobs: 2, utilization: 50 }],
  periodJobsList: [semMaquina, comRefugo, semResponsavel, job({ id: 'ok', order_number: 'OS-104' })],
  toDoJobs: 0,
  periodLossRate: 28.6,
  techniquePerformance: [],
  periodJobs: 4,
  periodCompletedJobs: 1,
  periodCompletedPieces: 10,
  periodLostPieces: 4,
  activeMachines: 1,
  activeTechniques: 1,
} as unknown as BIMetrics;

const props = {
  biMetrics,
  kpis: { inProgressJobs: 0, delayedJobs: 3 },
  oeeData: { overallAvailability: 80, overallOEE: 70, overallPerformance: 85, overallQuality: 90 },
  isLoading: false,
};

describe('FuturisticBI — analise de atrasos na tela de BI', () => {
  beforeEach(() => {
    navigate.mockClear();
    handleExport.mockClear();
  });

  it('monta o cartao de atrasos com os pedidos atrasados do periodo', () => {
    render(<FuturisticBI {...props} />);
    expect(screen.getByText('Atrasos & Causa Raiz')).toBeTruthy();
    // A lista de atrasos e o unico tabpanel da tela de BI.
    const lista = within(screen.getByRole('tabpanel'));
    expect(lista.getByText('OS-101')).toBeTruthy();
    expect(lista.getByText('OS-102')).toBeTruthy();
    expect(lista.getByText('OS-103')).toBeTruthy();
    // OS-104 nao esta atrasado: nao entra na lista de atrasos.
    expect(lista.queryByText('OS-104')).toBeNull();
  });

  it('a aba de causas raiz mostra os baldes derivados dos campos reais da OS', () => {
    render(<FuturisticBI {...props} />);
    // Radix Tabs troca de aba no mousedown, nao no click.
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Causas Raiz' }));
    const causas = within(screen.getByRole('tabpanel'));

    expect(causas.getByText('Máquina sem alocação')).toBeTruthy();
    expect(causas.getByText('Material / refugo')).toBeTruthy();
    expect(causas.getByText('Sem responsável')).toBeTruthy();
    // 3 atrasados, um por balde: 33% cada.
    expect(causas.getAllByText('33%')).toHaveLength(3);
  });

  it('clicar na linha do atraso leva ao pedido na tela de alertas', () => {
    render(<FuturisticBI {...props} />);
    const lista = within(screen.getByRole('tabpanel'));
    fireEvent.click(lista.getByText('OS-102'));
    expect(navigate).toHaveBeenCalledWith('/alerts?focus=atraso-refugo');
  });

  it('os botoes de exportacao do cartao chamam a exportacao de atrasos', () => {
    render(<FuturisticBI {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Exportar atrasos em CSV' }));
    expect(handleExport).toHaveBeenLastCalledWith('csv', 'Analise_Atrasos', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Exportar atrasos em PDF' }));
    expect(handleExport).toHaveBeenLastCalledWith('pdf', 'Analise_Atrasos', expect.anything());
  });
});
