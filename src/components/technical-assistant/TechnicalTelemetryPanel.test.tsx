import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

const { leituras } = vi.hoisted(() => ({ leituras: vi.fn() }));

vi.mock('@/features/maintenance/hooks/useSensorReadings', async () => {
  const real = await vi.importActual<typeof import('@/features/maintenance/hooks/useSensorReadings')>(
    '@/features/maintenance/hooks/useSensorReadings'
  );
  return { ...real, useSensorReadings: (...args: unknown[]) => leituras(...args) };
});

vi.mock('@/lib/recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AreaChart: ({ children }: { children: React.ReactNode }) => <div data-testid="grafico">{children}</div>,
  Area: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
}));

import { TechnicalTelemetryPanel } from './TechnicalTelemetryPanel';

const renderPanel = () =>
  render(
    <MemoryRouter>
      <TechnicalTelemetryPanel />
    </MemoryRouter>
  );

const leitura = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  machine_id: 'm1',
  vibration: 2.5,
  temperature: 182.44,
  power_w: 1100,
  speed_rpm: 90,
  source: 'sensor',
  sensor_id: 'MQTT-07',
  notes: null,
  recorded_at: '2026-12-09T10:00:00Z',
  machines: { name: 'Laser 01' },
  ...over,
});

describe('TechnicalTelemetryPanel — sai do Math.random e passa a ler o banco', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sem leitura, nao mostra numero e explica de onde o dado viria', () => {
    leituras.mockReturnValue({ data: [], isLoading: false, isError: false, error: null });
    const { container } = renderPanel();

    expect(screen.getByText('SEM LEITURA')).toBeInTheDocument();
    expect(screen.getByText(/Nenhuma leitura de telemetria registrada/)).toBeInTheDocument();
    expect(screen.queryByTestId('grafico')).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/°C|mm\/s/);
    // Nada de "dados simulados": o painel nao simula mais nada.
    expect(container.textContent).not.toMatch(/simulad/i);
  });

  it('mostra a ultima leitura real, a maquina, o sensor e a origem', () => {
    leituras.mockReturnValue({ data: [leitura()], isLoading: false, isError: false, error: null });
    renderPanel();

    expect(screen.getByText('182.4°C')).toBeInTheDocument();
    expect(screen.getByText('2.50 mm/s')).toBeInTheDocument();
    expect(screen.getByText('Laser 01')).toBeInTheDocument();
    expect(screen.getByText('MQTT-07')).toBeInTheDocument();
    expect(screen.getByText('SENSOR')).toBeInTheDocument();
    expect(screen.getByText('Últimas 1 leituras')).toBeInTheDocument();
  });

  it('a observacao exibida e a gravada na leitura, nao um alerta fixo', () => {
    leituras.mockReturnValue({
      data: [leitura({ notes: 'Ruído no eixo Z conferido pelo técnico' })],
      isLoading: false,
      isError: false,
      error: null,
    });
    renderPanel();

    expect(screen.getByText('Ruído no eixo Z conferido pelo técnico')).toBeInTheDocument();
    expect(screen.getByText(/Observação da leitura/)).toBeInTheDocument();
  });

  it('sem observacao na leitura, nenhum alerta e inventado', () => {
    leituras.mockReturnValue({ data: [leitura({ notes: null })], isLoading: false, isError: false, error: null });
    renderPanel();

    expect(screen.queryByText(/Observação da leitura/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Vibração anômala/)).not.toBeInTheDocument();
  });

  it('falha de leitura aparece como falha, nao como ausencia de dado', () => {
    leituras.mockReturnValue({
      data: [],
      isLoading: false,
      isError: true,
      error: new Error('network error'),
    });
    renderPanel();

    expect(screen.getByText(/Não foi possível ler a telemetria/)).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma leitura de telemetria registrada/)).not.toBeInTheDocument();
  });

  it('o link para os logs completos continua apontando para /admin/telemetria', () => {
    leituras.mockReturnValue({ data: [], isLoading: false, isError: false, error: null });
    renderPanel();

    expect(screen.getByRole('link', { name: /Visualizar Logs Completos/i })).toHaveAttribute(
      'href',
      '/admin/telemetria'
    );
  });
});
