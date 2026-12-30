import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ConfirmationProvider, useConfirmation } from '@/contexts/ConfirmationContext';

function Gatilho({ onResult }: { onResult: (ok: boolean) => void }) {
  const { confirm } = useConfirmation();
  return (
    <button
      onClick={async () => {
        const ok = await confirm({
          title: 'Excluir esta foto?',
          description: 'Ação permanente.',
          confirmLabel: 'Excluir',
          variant: 'destructive',
        });
        onResult(ok);
      }}
    >
      Abrir
    </button>
  );
}

describe('ConfirmationProvider (A.18.41)', () => {
  it('mostra o dialogo e resolve true ao confirmar', async () => {
    let resultado: boolean | null = null;
    render(
      <ConfirmationProvider>
        <Gatilho onResult={(ok) => { resultado = ok; }} />
      </ConfirmationProvider>,
    );

    await act(async () => { fireEvent.click(screen.getByText('Abrir')); });
    expect(await screen.findByText('Excluir esta foto?')).toBeTruthy();
    expect(screen.getByText('Ação permanente.')).toBeTruthy();

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Excluir' })); });
    expect(resultado).toBe(true);
  });

  it('resolve false ao cancelar', async () => {
    let resultado: boolean | null = null;
    render(
      <ConfirmationProvider>
        <Gatilho onResult={(ok) => { resultado = ok; }} />
      </ConfirmationProvider>,
    );

    await act(async () => { fireEvent.click(screen.getByText('Abrir')); });
    const cancelar = await screen.findByRole('button', { name: 'Cancelar' });
    await act(async () => { fireEvent.click(cancelar); });
    expect(resultado).toBe(false);
  });
});
