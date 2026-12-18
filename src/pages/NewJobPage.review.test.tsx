import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewStep } from './NewJobPage';

const values = {
  order_number: 'OS-2024-001',
  client: 'Cliente A',
  product: 'Caneca',
  quantity: '10',
  technique_id: 't1',
  machine_id: 'm1',
  start_time: '08:00',
  end_time: '10:00',
  priority: 'high' as const,
  gravure_color: 'Preto',
  notes: 'Observação',
};

describe('NewJobPage — etapa Revisar e confirmar (A.18.133)', () => {
  it('resume os dados que serao gravados', () => {
    render(
      <ReviewStep
        values={values}
        techniqueName="Laser"
        machineName="Máquina 1"
        scheduledDate="10/12/2026"
        onEdit={() => {}}
      />,
    );
    expect(screen.getByTestId('job-review-step')).toBeInTheDocument();
    expect(screen.getByText('OS-2024-001')).toBeInTheDocument();
    expect(screen.getByText('Laser')).toBeInTheDocument();
    expect(screen.getByText('Máquina 1')).toBeInTheDocument();
    expect(screen.getByText('10/12/2026')).toBeInTheDocument();
    expect(screen.getByText('08:00 às 10:00')).toBeInTheDocument();
    expect(screen.getByText('Alta')).toBeInTheDocument();
  });

  it('marca campos vazios como nao informados', () => {
    render(
      <ReviewStep
        values={{ ...values, gravure_color: '', notes: '' }}
        scheduledDate=""
        onEdit={() => {}}
      />,
    );
    expect(screen.getAllByText('Não informado').length).toBeGreaterThanOrEqual(3);
  });

  it('volta para a etapa pedida ao editar', async () => {
    const onEdit = vi.fn();
    render(<ReviewStep values={values} scheduledDate="" onEdit={onEdit} />);
    await userEvent.click(screen.getByRole('button', { name: /editar agendamento/i }));
    expect(onEdit).toHaveBeenCalledWith(1);
  });
});
