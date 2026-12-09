import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

// O painel so precisa do hook de deteccao e do modal de detalhes; o modal real
// puxa meio sistema (Radix, supabase, realtime), entao entra um dublê que so
// registra o que recebeu.
const { stuckJobsMock, modalProps } = vi.hoisted(() => ({
  stuckJobsMock: vi.fn(),
  modalProps: vi.fn(),
}));

vi.mock('@/features/jobs', () => ({
  useStuckJobsDetection: () => stuckJobsMock(),
}));

vi.mock('@/components/jobs/JobDetailsModal', () => ({
  JobDetailsModal: (props: { job: { id: string } | null; open: boolean }) => {
    modalProps(props);
    return <div data-testid="modal-detalhes" data-open={String(props.open)} data-job={props.job?.id ?? ''} />;
  },
}));

import { StuckJobsPanel } from './StuckJobsPanel';

const stuck = (id: string, order: string) => ({
  job: { id, order_number: order, client: 'Cliente' },
  hoursInProduction: 30,
  severity: 'critical' as const,
  message: 'parado',
});

describe('StuckJobsPanel — o botao "Investigar" abre a OS parada', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('nao renderiza nada quando nao ha OS parada', () => {
    stuckJobsMock.mockReturnValue({ stuckJobs: [], hasStuckJobs: false });
    const { container } = render(<StuckJobsPanel />);
    expect(container).toBeEmptyDOMElement();
  });

  it('comeca com o modal fechado e sem OS escolhida', () => {
    stuckJobsMock.mockReturnValue({ stuckJobs: [stuck('j1', 'PED-1')], hasStuckJobs: true });
    render(<StuckJobsPanel />);
    expect(screen.getByTestId('modal-detalhes').getAttribute('data-open')).toBe('false');
    expect(screen.getByTestId('modal-detalhes').getAttribute('data-job')).toBe('');
  });

  it('clicar em "Investigar" abre o modal com a OS daquela linha', () => {
    stuckJobsMock.mockReturnValue({
      stuckJobs: [stuck('j1', 'PED-1'), stuck('j2', 'PED-2')],
      hasStuckJobs: true,
    });
    render(<StuckJobsPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Investigar OS PED-2' }));

    const modal = screen.getByTestId('modal-detalhes');
    expect(modal.getAttribute('data-open')).toBe('true');
    expect(modal.getAttribute('data-job')).toBe('j2');
  });

  it('o clique no botao para de subir ali (nao chega em quem envolve o painel)', () => {
    stuckJobsMock.mockReturnValue({ stuckJobs: [stuck('j1', 'PED-1')], hasStuckJobs: true });
    const noPai = vi.fn();
    render(
      // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- sonda de propagacao do teste, nao interface
      <div onClick={noPai}>
        <StuckJobsPanel />
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Investigar OS PED-1' }));
    expect(noPai).not.toHaveBeenCalled();
    expect(screen.getByTestId('modal-detalhes').getAttribute('data-job')).toBe('j1');

    // Contraste: o clique na linha nao e barrado, entao chega ao pai — prova que
    // a sonda funciona e que so o botao chama stopPropagation.
    const linha = screen.getByRole('button', { name: 'Investigar OS PED-1' }).closest('div.cursor-pointer');
    fireEvent.click(linha!);
    expect(noPai).toHaveBeenCalledTimes(1);
  });

  it('clicar na linha (fora do botao) tambem abre a OS — comportamento que ja existia', () => {
    stuckJobsMock.mockReturnValue({ stuckJobs: [stuck('j1', 'PED-1')], hasStuckJobs: true });
    render(<StuckJobsPanel />);

    const linha = screen.getByRole('button', { name: 'Investigar OS PED-1' }).closest('div.cursor-pointer');
    fireEvent.click(linha!);

    expect(screen.getByTestId('modal-detalhes').getAttribute('data-open')).toBe('true');
    expect(screen.getByTestId('modal-detalhes').getAttribute('data-job')).toBe('j1');
  });
});
