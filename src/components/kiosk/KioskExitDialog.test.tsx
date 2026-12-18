import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KioskExitDialog } from './KioskExitDialog';

describe('KioskExitDialog (A.18.135)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_KIOSK_EXIT_PIN', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sai direto quando nenhum PIN esta configurado', async () => {
    const onConfirmed = vi.fn();
    render(<KioskExitDialog open onOpenChange={() => {}} onConfirmed={onConfirmed} />);
    await userEvent.click(screen.getByRole('button', { name: /sair/i }));
    expect(onConfirmed).toHaveBeenCalled();
  });

  it('barra a saida com PIN errado', async () => {
    vi.stubEnv('VITE_KIOSK_EXIT_PIN', '2468');
    const onConfirmed = vi.fn();
    render(<KioskExitDialog open onOpenChange={() => {}} onConfirmed={onConfirmed} />);
    await userEvent.type(screen.getByLabelText(/pin/i), '0000');
    await userEvent.click(screen.getByRole('button', { name: /sair/i }));
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/PIN incorreto/i);
  });

  it('libera a saida com o PIN correto', async () => {
    vi.stubEnv('VITE_KIOSK_EXIT_PIN', '2468');
    const onConfirmed = vi.fn();
    render(<KioskExitDialog open onOpenChange={() => {}} onConfirmed={onConfirmed} />);
    await userEvent.type(screen.getByLabelText(/pin/i), '2468{Enter}');
    expect(onConfirmed).toHaveBeenCalled();
  });
});
