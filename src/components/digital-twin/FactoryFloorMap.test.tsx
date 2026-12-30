import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const { machinesMock, leituras, oeeRows, jobRows } = vi.hoisted(() => ({
  machinesMock: vi.fn(),
  leituras: vi.fn(),
  oeeRows: { current: [] as Array<Record<string, unknown>> },
  jobRows: { current: [] as Array<Record<string, unknown>> },
}));

vi.mock('@/features/maintenance/hooks/useTPM', () => ({
  useTPM: () => ({ machines: machinesMock() }),
}));

vi.mock('@/features/maintenance/hooks/useSensorReadings', async () => {
  const real = await vi.importActual<typeof import('@/features/maintenance/hooks/useSensorReadings')>(
    '@/features/maintenance/hooks/useSensorReadings'
  );
  return { ...real, useSensorReadings: (...args: unknown[]) => leituras(...args) };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      if (tabela === 'machine_health_metrics') {
        const resultado = Promise.resolve({ data: oeeRows.current, error: null });
        const chain = {
          select: () => chain,
          order: () => chain,
          limit: () => resultado,
        };
        return chain;
      }
      // jobs
      const chain = {
        select: () => chain,
        eq: () => Promise.resolve({ data: jobRows.current, error: null }),
      };
      return chain;
    },
  },
}));

// O TooltipContent do Radix so monta no hover, e o jsdom nao tem as APIs de
// ponteiro que ele usa; aqui o conteudo e renderizado direto para dar para
// medir que numero a tela mostra.
vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Tooltip: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TooltipContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { FactoryFloorMap } from './FactoryFloorMap';

const renderMapa = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FactoryFloorMap />
    </QueryClientProvider>
  );
};

describe('FactoryFloorMap — carga, temperatura e OEE saem de fonte real', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    machinesMock.mockReturnValue([{ id: 'm1', name: 'Laser 01' }]);
    leituras.mockReturnValue({ data: [] });
    oeeRows.current = [];
    jobRows.current = [];
  });

  it('a legenda diz de onde vem cada numero, sem falar de demonstracao', () => {
    renderMapa();
    expect(screen.getByText(/AVANÇO: O\.S\. · TEMP: SENSOR · OEE: MÉTRICA DIÁRIA/)).toBeInTheDocument();
    expect(screen.queryByText(/DEMONSTRAÇÃO/i)).not.toBeInTheDocument();
  });

  it('o filtro de calor passou de "Carga Nominal" para o avanco da O.S.', () => {
    renderMapa();
    expect(screen.getByLabelText('Avanço da O.S.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Carga Nominal')).not.toBeInTheDocument();
  });

  it('maquina parada e sem metrica mostra "—", nao numero inventado', async () => {
    renderMapa();
    await waitFor(() => expect(screen.getByText('IDLE')).toBeInTheDocument());
    // Nenhum valor com unidade: a maquina nao tem leitura nem OEE.
    expect(document.body.textContent).not.toMatch(/\d+\.\d°C/);
  });

  it('pede a janela de leituras da fabrica ao hook de telemetria', () => {
    renderMapa();
    expect(leituras).toHaveBeenCalledWith(expect.objectContaining({ limit: 200 }));
  });

  it('usa a temperatura da ultima leitura e o OEE calculado da maquina', async () => {
    leituras.mockReturnValue({
      data: [
        { id: 'a', machine_id: 'm1', temperature: 50, vibration: null, power_w: null, speed_rpm: null, source: 'sensor', sensor_id: null, notes: null, recorded_at: '2026-12-09T09:00:00Z' },
        { id: 'b', machine_id: 'm1', temperature: 61.5, vibration: null, power_w: null, speed_rpm: null, source: 'sensor', sensor_id: null, notes: null, recorded_at: '2026-12-09T10:00:00Z' },
      ],
    });
    oeeRows.current = [{ machine_id: 'm1', oee_score: 77.5, calculated_at: '2026-12-09T08:00:00Z' }];

    renderMapa();

    await waitFor(() => expect(screen.getByText('61.5°C')).toBeInTheDocument());
    expect(screen.getByText('77.5%')).toBeInTheDocument();
  });
});
