import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { JobQuickActions } from './JobQuickActions';
import type { JobStatus } from '@/types/scheduling';

describe('JobQuickActions do calendário - só oferece o que o banco aceita', () => {
  it.each<[JobStatus, string[]]>([
    ['queue', []],
    ['scheduled', ['Iniciar']],
    ['ready', ['Iniciar']],
    ['waiting_art', []],
    ['waiting_material', []],
    ['production', ['Pausar', 'Finalizar']],
    ['paused', ['Iniciar']],
    ['delayed', ['Iniciar']],
    ['rework', ['Iniciar', 'Finalizar']],
    ['finished', []],
    ['cancelled', []],
  ])('OS em %s oferece %j', (status, rotulos) => {
    const { container } = render(<JobQuickActions jobId="job-1" currentStatus={status} onStatusChange={vi.fn()} />);

    expect(screen.queryAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(rotulos);
    // Sem ação não sobra nem o contêiner: o calendário semanal esconde a divisória vazia.
    if (rotulos.length === 0) expect(container).toBeEmptyDOMElement();
  });

  it('clicar envia o status de destino', () => {
    const onStatusChange = vi.fn();
    render(<JobQuickActions jobId="job-1" currentStatus="rework" onStatusChange={onStatusChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }));

    expect(onStatusChange).toHaveBeenCalledWith('job-1', 'finished');
  });
});
