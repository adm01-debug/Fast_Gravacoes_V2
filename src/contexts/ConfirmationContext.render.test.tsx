import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { ConfirmationProvider, useConfirmation } from './ConfirmationContext';

function Gatilho({ onResolve }: { onResolve: (v: boolean) => void }) {
  const { confirm } = useConfirmation();
  const [pendente, setPendente] = useState(false);
  return (
    <button
      onClick={async () => {
        setPendente(true);
        const ok = await confirm({
          title: 'Excluir foto?',
          description: 'A foto sai do servidor.',
          confirmLabel: 'Excluir',
          variant: 'destructive',
        });
        setPendente(false);
        onResolve(ok);
      }}
    >
      {pendente ? 'aguardando' : 'excluir'}
    </button>
  );
}

describe('ConfirmationContext', () => {
  it('desenha o diálogo e resolve a Promise ao confirmar', async () => {
    let resolvido: boolean | null = null;
    render(
      <ConfirmationProvider>
        <Gatilho onResolve={(v) => { resolvido = v; }} />
      </ConfirmationProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'excluir' }));
    expect(await screen.findByText('Excluir foto?')).toBeTruthy();
    expect(screen.getByText('A foto sai do servidor.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await screen.findByRole('button', { name: 'excluir' });
    expect(resolvido).toBe(true);
  });

  it('resolve false ao cancelar', async () => {
    let resolvido: boolean | null = null;
    render(
      <ConfirmationProvider>
        <Gatilho onResolve={(v) => { resolvido = v; }} />
      </ConfirmationProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'excluir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));

    await screen.findByRole('button', { name: 'excluir' });
    expect(resolvido).toBe(false);
  });
});
