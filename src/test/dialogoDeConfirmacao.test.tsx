import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import { ConfirmationProvider, useConfirmation } from '@/contexts/ConfirmationContext';

// Trava o defeito: o ConfirmationProvider so guardava o pedido em estado e nao
// desenhava nada. Quem chamava confirm() (exclusao de foto, de tecnica, de OS)
// ficava esperando uma resposta que nunca vinha e a acao nunca acontecia.

function Gatilho({ rotulo, variant }: { rotulo: string; variant?: 'default' | 'destructive' }) {
  const { confirm } = useConfirmation();
  const [resposta, setResposta] = React.useState<string>('pendente');
  return (
    <button
      onClick={async () => {
        const ok = await confirm({ title: 'Excluir item?', description: 'Nao tem desfazer.', confirmLabel: rotulo, variant });
        setResposta(ok ? 'confirmado' : 'cancelado');
      }}
    >
      Abrir {resposta}
    </button>
  );
}

describe('dialogo de confirmacao do sistema', () => {
  it('mostra o pedido e devolve true quando o usuario confirma', async () => {
    render(
      <ConfirmationProvider>
        <Gatilho rotulo="Excluir" variant="destructive" />
      </ConfirmationProvider>,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Abrir/ }));
    });
    expect(screen.getByText('Excluir item?')).toBeTruthy();
    expect(screen.getByText('Nao tem desfazer.')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    });
    expect(screen.getByRole('button', { name: /Abrir/ }).textContent).toContain('confirmado');
    expect(screen.queryByText('Excluir item?')).toBeNull();
  });

  it('devolve false quando o usuario cancela', async () => {
    render(
      <ConfirmationProvider>
        <Gatilho rotulo="Excluir" />
      </ConfirmationProvider>,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Abrir/ }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    });
    expect(screen.getByRole('button', { name: /Abrir/ }).textContent).toContain('cancelado');
  });
});
