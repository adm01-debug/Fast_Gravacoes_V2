import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type React from 'react';

const mocks = vi.hoisted(() => ({ saude: vi.fn() }));

vi.mock('@/lib/recharts', () => ({
  ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  AreaChart: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Area: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}));
vi.mock('@/features/maintenance/hooks/useSaudeManutencao', () => ({
  useSaudeManutencao: () => mocks.saude(),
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

describe('TechnicalTelemetryPanel — saúde real da manutenção', () => {
  beforeEach(() => {
    mocks.saude.mockReturnValue(SAUDE_EM_DIA);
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