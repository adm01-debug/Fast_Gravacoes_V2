import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type React from 'react';

const mocks = vi.hoisted(() => ({ saude: vi.fn(), frota: vi.fn() }));

vi.mock('@/lib/recharts', () => ({
  ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Bar: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}));
vi.mock('@/features/maintenance/hooks/useSaudeManutencao', () => ({
  useSaudeManutencao: () => mocks.saude(),
}));
vi.mock('@/features/production/hooks/useFleetTelemetry', () => ({
  useFleetTelemetry: () => mocks.frota(),
}));

import { TechnicalTelemetryPanel } from './TechnicalTelemetryPanel';

function montar() {
  return render(
    <MemoryRouter>
      <TechnicalTelemetryPanel />
    </MemoryRouter>
  );
}

const SAUDE_EM_DIA = {
  alertasAbertos: 0,
  alertasCriticos: 0,
  preventivasAtrasadas: 0,
  ultimaManutencaoEm: null,
  carregando: false,
  falhou: false,
};

const FROTA_VAZIA = { data: [], isLoading: false, isError: false, refetch: vi.fn() };

describe('TechnicalTelemetryPanel — saúde real da manutenção', () => {
  beforeEach(() => {
    mocks.saude.mockReturnValue(SAUDE_EM_DIA);
    mocks.frota.mockReturnValue(FROTA_VAZIA);
  });

  it('não exibe infraestrutura inventada', () => {
    montar();
    expect(screen.queryByText(/12ms/i)).toBeNull();
    expect(screen.queryByText(/GPU Clusters/i)).toBeNull();
    expect(screen.queryByText(/eixo Z/i)).toBeNull();
    expect(screen.queryByText(/SYNCED/i)).toBeNull();
    expect(screen.queryByText(/Knowledge Base/i)).toBeNull();
  });

  it('mostra as contagens reais e a data da última manutenção', () => {
    mocks.saude.mockReturnValue({
      alertasAbertos: 3,
      alertasCriticos: 0,
      preventivasAtrasadas: 2,
      ultimaManutencaoEm: '2026-12-01T13:45:00Z',
      carregando: false,
      falhou: false,
    });
    montar();

    expect(screen.getByText('Alertas abertos')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('Preventivas atrasadas')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText(/01\/12\/2026/)).toBeTruthy();
    expect(screen.getByText('2 preventiva(s) atrasada(s)')).toBeTruthy();
  });

  it('alerta crítico tem prioridade sobre preventiva atrasada', () => {
    mocks.saude.mockReturnValue({
      alertasAbertos: 4,
      alertasCriticos: 1,
      preventivasAtrasadas: 5,
      ultimaManutencaoEm: null,
      carregando: false,
      falhou: false,
    });
    montar();

    expect(screen.getByText('1 alerta(s) crítico(s) sem tratamento')).toBeTruthy();
    expect(screen.getByText('sem registro')).toBeTruthy();
  });

  it('declara quando a leitura falhou em vez de fingir que está tudo em dia', () => {
    mocks.saude.mockReturnValue({ ...SAUDE_EM_DIA, falhou: true });
    montar();

    expect(screen.getByText('Manutenções indisponíveis')).toBeTruthy();
    expect(screen.queryByText('Nenhum alerta aberto')).toBeNull();
  });
});

describe('TechnicalTelemetryPanel — telemetria real da frota', () => {
  beforeEach(() => {
    mocks.saude.mockReturnValue(SAUDE_EM_DIA);
    mocks.frota.mockReturnValue(FROTA_VAZIA);
  });

  it('não desenha série simulada: sem métrica, diz que não há medição', () => {
    montar();
    expect(screen.getByText('Nenhuma métrica calculada')).toBeTruthy();
    expect(screen.getByText('SEM MEDIÇÃO')).toBeTruthy();
    expect(screen.queryByText(/Demonstração/i)).toBeNull();
    expect(screen.queryByText(/DADOS SIMULADOS/i)).toBeNull();
    expect(screen.queryByText(/Monitoramento SPC/i)).toBeNull();
  });

  it('carregando: não mostra número nem vazio enquanto a consulta corre', () => {
    mocks.frota.mockReturnValue({ ...FROTA_VAZIA, isLoading: true });
    montar();
    expect(screen.getByText('Carregando telemetria da frota…')).toBeTruthy();
    expect(screen.queryByText('Nenhuma métrica calculada')).toBeNull();
  });

  it('erro de leitura vira aviso com botão de nova tentativa', () => {
    const refetch = vi.fn();
    mocks.frota.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    montar();

    expect(screen.getByText('Telemetria indisponível')).toBeTruthy();
    const botao = screen.getByRole('button', { name: /tentar novamente/i });
    botao.click();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('com métrica, mostra OEE médio, produção, perdas e MTBF da frota', () => {
    mocks.frota.mockReturnValue({
      ...FROTA_VAZIA,
      data: [
        { machineId: 'm1', machineName: 'GRV-01', oee: 80, produced: 100, jobs: 4, losses: 3, mtbf: 20, calculatedAt: '2026-12-16T04:10:00Z' },
        { machineId: 'm2', machineName: 'GRV-02', oee: 60, produced: 50, jobs: 2, losses: 1, mtbf: 10, calculatedAt: '2026-12-16T04:10:00Z' },
      ],
    });
    montar();

    expect(screen.getByText('OEE médio')).toBeTruthy();
    expect(screen.getByText('70.0%')).toBeTruthy();
    expect(screen.getByText('Produzido')).toBeTruthy();
    expect(screen.getByText('150')).toBeTruthy();
    expect(screen.getByText('Perdas no período')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('MTBF médio')).toBeTruthy();
    expect(screen.getByText('15.0 h')).toBeTruthy();
    expect(screen.getByText('2 máq.')).toBeTruthy();
    expect(screen.queryByText('Nenhuma métrica calculada')).toBeNull();
  });

  it('máquina sem ciclo não vira zero: OEE médio diz sem medição', () => {
    mocks.frota.mockReturnValue({
      ...FROTA_VAZIA,
      data: [
        { machineId: 'm1', machineName: 'GRV-01', oee: null, produced: 0, jobs: 0, losses: 0, mtbf: null, calculatedAt: '2026-12-16T04:10:00Z' },
      ],
    });
    montar();

    expect(screen.getAllByText('sem medição').length).toBeGreaterThanOrEqual(2);
  });
});
