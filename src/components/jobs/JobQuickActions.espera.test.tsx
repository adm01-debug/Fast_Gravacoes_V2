import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { JobQuickActions } from './JobQuickActions';

function renderAcoes(status: string) {
  const handleAction = vi.fn();
  render(<JobQuickActions job={{ id: 'job-1', status } as never} handleAction={handleAction} />);
  return handleAction;
}

describe('JobQuickActions - esperas de arte e material', () => {
  it.each(['queue', 'scheduled', 'ready'])('OS em %s pode ir para as duas esperas', (status) => {
    const handleAction = renderAcoes(status);

    fireEvent.click(screen.getByRole('button', { name: 'Aguardando arte' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aguardando material' }));

    expect(handleAction.mock.calls).toEqual([['wait-art'], ['wait-material']]);
    expect(screen.queryByRole('button', { name: /voltar para a fila/ })).toBeNull();
  });

  it('OS aguardando arte não pode ser iniciada: só volta para a fila, troca de espera ou cancela', () => {
    const handleAction = renderAcoes('waiting_art');

    expect(screen.queryByRole('button', { name: 'Iniciar Produção' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Marcar Retrabalho' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aguardando arte' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Aguardando material' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar OS' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Arte aprovada: voltar para a fila' }));
    expect(handleAction).toHaveBeenCalledWith('release');
  });

  it('OS aguardando material mostra a volta com o rótulo do material', () => {
    renderAcoes('waiting_material');

    expect(screen.queryByRole('button', { name: 'Iniciar Produção' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Material liberado: voltar para a fila' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aguardando arte' })).toBeTruthy();
  });

  it.each(['production', 'paused', 'delayed', 'rework', 'finished', 'cancelled'])(
    'OS em %s não oferece espera (só antes de começar)',
    (status) => {
      renderAcoes(status);
      expect(screen.queryByRole('button', { name: 'Aguardando arte' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Aguardando material' })).toBeNull();
      expect(screen.queryByRole('button', { name: /voltar para a fila/ })).toBeNull();
    },
  );
});
