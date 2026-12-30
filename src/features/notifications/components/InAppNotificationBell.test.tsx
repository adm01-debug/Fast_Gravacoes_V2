import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { NotificationsProvider, useNotificationsContext } from '@/contexts/NotificationsContext';
import { InAppNotificationBell } from './InAppNotificationBell';

function Publicador({ titulo, mensagem }: { titulo: string; mensagem: string }) {
  const { add } = useNotificationsContext();
  return (
    <button onClick={() => add({ title: titulo, message: mensagem, type: 'warning', href: '/alerts' })}>
      publicar
    </button>
  );
}

const montar = (children: ReactNode) =>
  render(
    <MemoryRouter>
      <NotificationsProvider>{children}</NotificationsProvider>
    </MemoryRouter>
  );

describe('InAppNotificationBell — o aviso gerado no sistema aparece na tela (A.8.47/A.8.48)', () => {
  it('mostra o contador, lista o evento e marca como lido', () => {
    montar(
      <>
        <Publicador titulo="Job Atrasado!" mensagem="PED-1 atrasado" />
        <InAppNotificationBell />
      </>
    );

    expect(screen.getByLabelText('Avisos em tempo real')).toBeInTheDocument();

    fireEvent.click(screen.getByText('publicar'));

    expect(screen.getByLabelText('Avisos em tempo real (1 não lidos)')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Avisos em tempo real (1 não lidos)'));
    expect(screen.getByText('Job Atrasado!')).toBeInTheDocument();
    expect(screen.getByText('PED-1 atrasado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /abrir/i })).toHaveAttribute('href', '/alerts');

    fireEvent.click(screen.getByLabelText('Marcar "Job Atrasado!" como lido'));
    expect(screen.getByLabelText('Avisos em tempo real')).toBeInTheDocument();
  });

  it('clicar no destino marca como lido e fecha o painel', () => {
    montar(
      <>
        <Publicador titulo="Job Atrasado!" mensagem="PED-1 atrasado" />
        <InAppNotificationBell />
      </>
    );

    fireEvent.click(screen.getByText('publicar'));
    fireEvent.click(screen.getByLabelText('Avisos em tempo real (1 não lidos)'));
    fireEvent.click(screen.getByRole('link', { name: /abrir/i }));

    expect(screen.getByLabelText('Avisos em tempo real')).toBeInTheDocument();
    expect(screen.queryByText('PED-1 atrasado')).not.toBeInTheDocument();
  });

  it('sem provider o layout continua de pé e o sino fica oculto', () => {
    render(
      <MemoryRouter>
        <InAppNotificationBell />
      </MemoryRouter>
    );
    expect(screen.queryByLabelText(/Avisos em tempo real/)).not.toBeInTheDocument();
  });
});