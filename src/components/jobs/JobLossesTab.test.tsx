import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { JobLossesTab } from './JobLossesTab';

const recordLossAsync = vi.hoisted(() => vi.fn());

vi.mock('@/features/production', () => ({
  useProductionLosses: () => ({ losses: [], isLoading: false, recordLossAsync, isRecording: false }),
}));

const quantidade = () => screen.getByLabelText('Peças perdidas') as HTMLInputElement;

describe('JobLossesTab - validação do registro de perda', () => {
  beforeEach(() => {
    recordLossAsync.mockReset();
    recordLossAsync.mockResolvedValue(undefined);
  });

  it('não registra quantidade zero e mostra o motivo', async () => {
    render(<JobLossesTab jobId="j1" />);

    fireEvent.change(quantidade(), { target: { value: '0' } });
    fireEvent.submit(quantidade().closest('form')!);

    expect(await screen.findByText('Informe uma quantidade maior que zero.')).toBeInTheDocument();
    expect(recordLossAsync).not.toHaveBeenCalled();
  });

  it('registra o mesmo corpo de antes e volta a quantidade para 1', async () => {
    render(<JobLossesTab jobId="j1" />);

    fireEvent.change(quantidade(), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Observações'), { target: { value: '  lente suja ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar perda' }));

    await waitFor(() => expect(quantidade().value).toBe('1'));
    expect(recordLossAsync).toHaveBeenCalledWith({
      job_id: 'j1',
      quantity: 3,
      loss_type: 'performance',
      notes: 'lente suja',
    });
  });
});
