import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { TPMScheduleList } from './TPMScheduleList';
import type { MaintenanceSchedule } from '@/features/maintenance/hooks/useTPM';

const onStartMaintenance = vi.fn();
const onEditSchedule = vi.fn();
const onDeactivateSchedule = vi.fn();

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

    fireEvent.click(screen.getByRole('button', { name: /Confirmar/i }));
    expect(onDeactivateSchedule).toHaveBeenCalledTimes(1);
    expect(onDeactivateSchedule.mock.calls[0][0].id).toBe('sched-1');
  });

  it('cancelar a confirmacao nao desativa', () => {
    renderList(true);

    fireEvent.click(screen.getByRole('button', { name: /Desativar Troca de óleo/i }));
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));

    expect(onDeactivateSchedule).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Executar/i })).toBeInTheDocument();
  });
});
