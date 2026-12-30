import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FactoryFloorMap } from './FactoryFloorMap';
import { progressoDaOp } from './progressoDaOp';
import type { LeituraTelemetria } from '@/features/maintenance/hooks/useTelemetriaMaquinas';

const leituras = vi.hoisted(() => ({ atual: {} as Record<string, LeituraTelemetria> }));
const registrarLeitura = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false }));

vi.mock('@/features/maintenance/hooks/useTPM', () => ({
  useTPM: () => ({ machines: [{ id: 'maq-1', name: 'MAQ-01' }] }),
}));

vi.mock('@/features/maintenance/hooks/useTelemetriaMaquinas', () => ({
  numeroOuNulo: (valor: number | string | null | undefined) => {
    if (valor === null || valor === undefined || valor === '') return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
  },
  useTelemetriaMaquinas: () => ({ leituras: leituras.atual, carregando: false, falhou: false }),
  useRegistrarLeitura: () => registrarLeitura,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => Promise.resolve({ data: [], error: null }),
      }),
    }),
  },
}));

describe('progressoDaOp', () => {
  it('calcula o avanço real da OP', () => {
    expect(progressoDaOp({ id: '1', machine_id: 'maq-1', quantity: 100, produced_quantity: 40 })).toBe(40);
  });

  it('devolve null quando a meta de peças não foi informada', () => {
    expect(progressoDaOp({ id: '1', machine_id: 'maq-1', quantity: 0, produced_quantity: 10 })).toBeNull();
    expect(progressoDaOp(null)).toBeNull();
  });

  it('nunca passa de 100 nem fica negativo', () => {
    expect(progressoDaOp({ id: '1', machine_id: 'maq-1', quantity: 100, produced_quantity: 150 })).toBe(100);
    expect(progressoDaOp({ id: '1', machine_id: 'maq-1', quantity: 100, produced_quantity: -5 })).toBe(0);
  });
});

describe('FactoryFloorMap', () => {
  it('não desenha telemetria aleatória', () => {
    const fonte = readFileSync(path.join(process.cwd(), 'src/components/digital-twin/FactoryFloorMap.tsx'), 'utf8');

    expect(fonte).not.toContain('Math.random');
  });

  it('declara que a temperatura vem de leitura registrada', () => {
    leituras.atual = {};
    render(<FactoryFloorMap />);

    expect(screen.getByText('MAQ-01')).toBeInTheDocument();
    expect(screen.getByText(/ÚLTIMA LEITURA DE TELEMETRIA REGISTRADA/)).toBeInTheDocument();
    expect(screen.queryByText(/DEMONSTRAÇÃO/)).not.toBeInTheDocument();
  });

  it('mostra a temperatura real da última leitura da máquina', async () => {
    leituras.atual = {
      'maq-1': {
        machineId: 'maq-1',
        vibration: null,
        temperature: 72.4,
        powerW: null,
        speedRpm: null,
        fonte: 'sensor',
        registradaEm: '2026-12-09T10:00:00Z',
      },
    };
    render(<FactoryFloorMap />);

    const cartao = screen.getByText('MAQ-01');
    await userEvent.hover(cartao);

    expect(await screen.findByText(/72\.4 °C/)).toBeInTheDocument();
    expect(await screen.findByText(/Última leitura · sensor/)).toBeInTheDocument();
  });

  it('avisa quando não há leitura registrada em vez de inventar temperatura', async () => {
    leituras.atual = {};
    render(<FactoryFloorMap />);

    await userEvent.hover(screen.getByText('MAQ-01'));

    expect(await screen.findByText(/Sem leitura de telemetria registrada/)).toBeInTheDocument();
    expect(await screen.findByText(/Equipamento em Standby/)).toBeInTheDocument();
  });

  it('marca leitura simulada como simulação, nunca como sensor', async () => {
    leituras.atual = {
      'maq-1': {
        machineId: 'maq-1',
        vibration: null,
        temperature: 55,
        powerW: null,
        speedRpm: null,
        fonte: 'simulado',
        registradaEm: '2026-12-09T10:00:00Z',
      },
    };
    render(<FactoryFloorMap />);

    await userEvent.hover(screen.getByText('MAQ-01'));

    expect(await screen.findByText(/Última leitura · simulação/)).toBeInTheDocument();
    expect(await screen.findByText('SIMULADO')).toBeInTheDocument();
  });

  it('registra a leitura digitada pelo operador como origem manual', async () => {
    leituras.atual = {};
    registrarLeitura.mutate.mockClear();
    render(<FactoryFloorMap />);

    await userEvent.click(screen.getByRole('button', { name: /Selecionar máquina maq-1/ }));
    expect(await screen.findByText(/Registrar leitura · MAQ-01/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/Temperatura/), '63.5');
    await userEvent.click(screen.getByRole('button', { name: 'Registrar leitura' }));

    expect(registrarLeitura.mutate).toHaveBeenCalledWith(
      { machineId: 'maq-1', temperature: 63.5, vibration: null, powerW: null },
      expect.anything(),
    );
  });

  it('não deixa registrar leitura sem nenhum valor informado', async () => {
    leituras.atual = {};
    registrarLeitura.mutate.mockClear();
    render(<FactoryFloorMap />);

    await userEvent.click(screen.getByRole('button', { name: /Selecionar máquina maq-1/ }));

    expect(screen.getByRole('button', { name: 'Registrar leitura' })).toBeDisabled();
  });
});
