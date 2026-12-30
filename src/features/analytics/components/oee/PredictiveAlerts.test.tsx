import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PredictiveAlerts } from './PredictiveAlerts';

const alerta = {
  machineId: 'maq-1',
  machineName: 'Plotter 01',
  type: 'performance',
  severity: 'medium' as const,
  message: 'Performance caiu 12% nos últimos 7 dias',
  trend: -12,
};

describe('PredictiveAlerts — ações dos alertas (etapa 082)', () => {
  it('Agendar Manutenção abre o agendamento com a máquina do alerta', () => {
    const onScheduleMaintenance = vi.fn();
    render(<PredictiveAlerts alerts={[alerta]} onScheduleMaintenance={onScheduleMaintenance} />);

    fireEvent.click(screen.getByRole('button', { name: /Agendar Manutenção/i }));

    expect(onScheduleMaintenance).toHaveBeenCalledWith('maq-1', 'Plotter 01');
  });

  it('Ignorar dispensa o alerta e fica desabilitado enquanto a dispensa corre', () => {
    const onDismiss = vi.fn();
    render(
      <PredictiveAlerts alerts={[alerta]} onDismiss={onDismiss} isDismissing={() => true} />,
    );

    const botao = screen.getByRole('button', { name: /Ignorar/i });
    expect(botao).toBeDisabled();
    fireEvent.click(botao);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('sem handlers não renderiza botões inertes', () => {
    render(<PredictiveAlerts alerts={[alerta]} />);
    expect(screen.queryByRole('button', { name: /Agendar Manutenção/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ignorar/i })).toBeNull();
  });
});
