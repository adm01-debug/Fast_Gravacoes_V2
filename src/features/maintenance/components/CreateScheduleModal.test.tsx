import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CreateScheduleModal } from './CreateScheduleModal';

vi.mock('./MaintenanceTypesManagerDialog', () => ({ MaintenanceTypesManagerDialog: () => null }));

const agendamento = {
  id: 's1',
  machine_id: 'm1',
  maintenance_type_id: 'limpeza',
  name: 'Limpeza da lente',
  description: null,
  interval_days: 15,
  next_due_at: '2026-12-30T12:00:00.000Z',
  estimated_duration_minutes: 45,
} as unknown as Parameters<typeof CreateScheduleModal>[0]['schedule'];

const montar = (props: Partial<Parameters<typeof CreateScheduleModal>[0]>) => {
  const onSubmit = vi.fn();
  render(
    <CreateScheduleModal
      machines={[]}
      maintenanceTypes={[]}
      onSubmit={onSubmit}
      isSubmitting={false}
      isOpen
      onOpenChange={vi.fn()}
      {...props}
    />,
  );
  return onSubmit;
};

describe('CreateScheduleModal - validação', () => {
  it('não envia sem máquina, tipo e nome, mesmo forçando o envio do formulário', async () => {
    const onSubmit = montar({});

    fireEvent.submit(screen.getByLabelText('Nome da Manutenção *').closest('form')!);
    await new Promise((r) => setTimeout(r, 0));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each(['machine_id', 'maintenance_type_id', 'name'])('não envia a edição com %s vazio', async (campo) => {
    const onSubmit = montar({ schedule: { ...agendamento, [campo]: '' } as NonNullable<typeof agendamento> });

    fireEvent.submit(screen.getByLabelText('Nome da Manutenção *').closest('form')!);
    await new Promise((r) => setTimeout(r, 0));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('na edição envia o mesmo corpo, com o vencimento no fim do dia', async () => {
    const onSubmit = montar({ schedule: agendamento });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      machine_id: 'm1',
      maintenance_type_id: 'limpeza',
      name: 'Limpeza da lente',
      description: '',
      interval_days: 15,
      next_due_at: new Date(2026, 11, 30, 23, 59, 59, 999).toISOString(),
      estimated_duration_minutes: 45,
    });
  });
});
