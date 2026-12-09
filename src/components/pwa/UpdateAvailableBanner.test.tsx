import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UpdateAvailableBanner } from './UpdateAvailableBanner';

const estado = vi.hoisted(() => ({ updateReady: false, reload: vi.fn() }));

vi.mock('@/hooks/useServiceWorkerUpdate', () => ({
  useServiceWorkerUpdate: () => estado,
}));

describe('UpdateAvailableBanner', () => {
  beforeEach(() => {
    estado.updateReady = false;
    estado.reload.mockClear();
  });

  it('nao aparece quando nao ha versao nova', () => {
    render(<UpdateAvailableBanner />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('avisa e recarrega ao clicar em recarregar', async () => {
    estado.updateReady = true;
    const user = userEvent.setup();
    render(<UpdateAvailableBanner />);

    expect(screen.getByRole('status')).toHaveTextContent(/nova versao disponivel/i);
    await user.click(screen.getByRole('button', { name: /recarregar agora/i }));
    expect(estado.reload).toHaveBeenCalledTimes(1);
  });

  it('some quando o operador oculta o aviso', async () => {
    estado.updateReady = true;
    const user = userEvent.setup();
    render(<UpdateAvailableBanner />);

    await user.click(screen.getByRole('button', { name: /ocultar aviso/i }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
