import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { TPMScheduleList } from './TPMScheduleList';
import type { MaintenanceSchedule } from '@/features/maintenance/hooks/useTPM';

const onStartMaintenance = vi.fn();
const onEditSchedule = vi.fn();
const onDeactivateSchedule = vi.fn();
const onCancelSchedule = vi.fn();
const onReactivateSchedule = vi.fn();

const schedule = {
  id: 'sched-1',
  machine_id: 'm1',
  maintenance_type_id: 'preventiva',
  name: 'Troca de óleo',
  description: null,
  interval_days: 30,
  last_completed_at: null,
  next_due_at: new Date(Date.now() + 10 * 86_400_000).toISOString(),
  estimated_duration_minutes: 60,
  is_active: true,
  created_by: null,
  created_at: new Date(Date.now() - 86_400_000).toISOString(),
  updated_at: new Date().toISOString(),
  machine: { id: 'm1', name: 'Laser 01', code: 'L01' },
} as unknown as MaintenanceSchedule;

const renderList = (canManageSchedules: boolean) =>
  render(
    <TPMScheduleList
      schedules={[schedule]}
      onStartMaintenance={onStartMaintenance}
      onEditSchedule={onEditSchedule}
      onDeactivateSchedule={onDeactivateSchedule}
      canManageSchedules={canManageSchedules}
    />,
  );

describe('TPMScheduleList — editar e desativar (etapas 282/283)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sem papel de escrita a linha so oferece Executar', () => {
    renderList(false);

    expect(screen.getByRole('button', { name: /Executar/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar Troca de óleo/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Desativar Troca de óleo/i })).toBeNull();
  });

  it('com papel de escrita, Editar chama o callback com o agendamento da linha', () => {
    renderList(true);

    fireEvent.click(screen.getByRole('button', { name: /Editar Troca de óleo/i }));

    expect(onEditSchedule).toHaveBeenCalledTimes(1);
    expect(onEditSchedule.mock.calls[0][0].id).toBe('sched-1');
  });

  it('desativar exige confirmacao e avisa que o historico fica', () => {
    renderList(true);

    fireEvent.click(screen.getByRole('button', { name: /Desativar Troca de óleo/i }));
    expect(onDeactivateSchedule).not.toHaveBeenCalled();
    expect(screen.getByText(/O histórico fica/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Desativar$/i }));
    expect(onDeactivateSchedule).toHaveBeenCalledTimes(1);
    expect(onDeactivateSchedule.mock.calls[0][0].id).toBe('sched-1');
  });

  it('cancelar a confirmacao nao desativa', () => {
    renderList(true);

    fireEvent.click(screen.getByRole('button', { name: /Desativar Troca de óleo/i }));
    // E496: o botao de recuar chama-se "Voltar" ? "Cancelar" ficou reservado
    // para o cancelamento do servico, que agora existe de verdade.
    fireEvent.click(screen.getByRole('button', { name: /Voltar/i }));

    expect(onDeactivateSchedule).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Executar/i })).toBeInTheDocument();
  });
});

describe('TPMScheduleList — E496 cancelar e reativar serviço', () => {
  beforeEach(() => vi.clearAllMocks());

  it('cancelar exige motivo antes de chamar o servidor', () => {
    render(
      <TPMScheduleList
        schedules={[schedule]}
        onStartMaintenance={onStartMaintenance}
        canManageSchedules
        onCancelSchedule={onCancelSchedule}
        onReactivateSchedule={onReactivateSchedule}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Cancelar servi/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Cancelar servi/ }));

    expect(onCancelSchedule).not.toHaveBeenCalled();
    expect(screen.getByText(/pelo menos 5 caracteres/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Por que est/i, { selector: 'textarea' }), {
      target: { value: 'Maquina parada para reforma' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Cancelar servi/ }));

    expect(onCancelSchedule).toHaveBeenCalledTimes(1);
    expect(onCancelSchedule.mock.calls[0][0].id).toBe('sched-1');
    expect(onCancelSchedule.mock.calls[0][1]).toBe('Maquina parada para reforma');
  });

  it('serviço cancelado mostra o motivo, não executa e oferece Reativar', () => {
    const cancelado = {
      ...schedule,
      cancelled_at: new Date().toISOString(),
      cancellation_reason: 'Maquina parada para reforma',
    } as unknown as MaintenanceSchedule;

    render(
      <TPMScheduleList
        schedules={[cancelado]}
        onStartMaintenance={onStartMaintenance}
        canManageSchedules
        onCancelSchedule={onCancelSchedule}
        onReactivateSchedule={onReactivateSchedule}
      />,
    );

    expect(screen.getAllByText(/Cancelado/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Maquina parada para reforma/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Executar/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Cancelar servi/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reativar/ }));
    expect(onReactivateSchedule).toHaveBeenCalledTimes(1);
    expect(onReactivateSchedule.mock.calls[0][0].id).toBe('sched-1');
  });
});
