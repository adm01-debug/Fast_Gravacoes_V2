import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const { leituras } = vi.hoisted(() => ({ leituras: vi.fn() }));

vi.mock('../hooks/useSensorReadings', async () => {
  const real = await vi.importActual<typeof import('../hooks/useSensorReadings')>('../hooks/useSensorReadings');
  return { ...real, useSensorReadings: (...args: unknown[]) => leituras(...args) };
});

// recharts nao mede nada em jsdom (ResponsiveContainer fica com 0x0); o que
// importa aqui e qual numero a tela mostra.
vi.mock('@/lib/recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AreaChart: ({ children }: { children: React.ReactNode }) => <div data-testid="grafico">{children}</div>,
  Area: () => null,
  Tooltip: () => null,
}));

import { VirtualSensorPanel } from './VirtualSensorPanel';

const leitura = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  machine_id: 'm1',
  vibration: 2.345,
  temperature: 41.27,
  power_w: 1234.5,
  speed_rpm: 98.7,
  source: 'sensor',
  sensor_id: 'MQTT-01',
  notes: null,
  recorded_at: '2026-12-09T10:00:00Z',
  ...over,
});

describe('VirtualSensorPanel — numero so quando ha medicao', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sem leitura, diz que nao ha registro e nao mostra numero nenhum', () => {
    leituras.mockReturnValue({ data: [], isLoading: false, isError: false, error: null });
    const { container } = render(<VirtualSensorPanel machineId="m1" />);

    expect(screen.getByText(/Nenhuma leitura registrada para esta máquina/)).toBeInTheDocument();
    expect(screen.getByText(/Sem leitura/)).toBeInTheDocument();
    expect(screen.queryByTestId('grafico')).not.toBeInTheDocument();
    // Nenhum valor com unidade de medida na tela.
    expect(container.textContent).not.toMatch(/mm\/s|°C|\bW\b|rpm/);
  });

  it('mostra os valores da ultima leitura, com a origem do dado', () => {
    leituras.mockReturnValue({
      data: [leitura({ id: 'r0', temperature: 30 }), leitura()],
      isLoading: false,
      isError: false,
      error: null,
    });
    render(<VirtualSensorPanel machineId="m1" />);

    expect(screen.getByText('2.35 mm/s')).toBeInTheDocument();
    expect(screen.getByText('41.3 °C')).toBeInTheDocument();
    expect(screen.getByText('1235 W')).toBeInTheDocument();
    expect(screen.getByText('99 rpm')).toBeInTheDocument();
    expect(screen.getByText(/SENSOR/)).toBeInTheDocument();
  });

  it('leitura simulada aparece marcada como simulada, nao como sensor', () => {
    leituras.mockReturnValue({
      data: [leitura({ source: 'simulado' })],
      isLoading: false,
      isError: false,
      error: null,
    });
    render(<VirtualSensorPanel machineId="m1" />);

    expect(screen.getByText(/SIMULADO/)).toBeInTheDocument();
    expect(screen.queryByText(/SENSOR ·/)).not.toBeInTheDocument();
  });

  it('coluna vazia na leitura vira "—", e nao um numero qualquer', () => {
    leituras.mockReturnValue({
      data: [leitura({ power_w: null, speed_rpm: null })],
      isLoading: false,
      isError: false,
      error: null,
    });
    render(<VirtualSensorPanel machineId="m1" />);

    expect(screen.getAllByText('—')).toHaveLength(2);
  });

  it('falha de leitura nao se passa por "sem dado"', () => {
    leituras.mockReturnValue({
      data: [],
      isLoading: false,
      isError: true,
      error: new Error('permission denied for table maintenance_sensor_readings'),
    });
    render(<VirtualSensorPanel machineId="m1" />);

    expect(screen.getByText(/Não foi possível ler a telemetria desta máquina/)).toBeInTheDocument();
    expect(screen.getByText(/permission denied/)).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma leitura registrada/)).not.toBeInTheDocument();
  });

  it('pede ao hook so as leituras daquela maquina', () => {
    leituras.mockReturnValue({ data: [], isLoading: false, isError: false, error: null });
    render(<VirtualSensorPanel machineId="m-42" />);

    expect(leituras).toHaveBeenCalledWith(expect.objectContaining({ machineId: 'm-42', limit: 20, enabled: true }));
  });
});
