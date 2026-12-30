import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useOperationGuard } from './use-operation-guard';

const toastInfo = vi.fn();
vi.mock('sonner', () => ({ toast: { info: (...args: unknown[]) => toastInfo(...args) } }));

function Comando({ ativo }: { ativo: boolean }) {
  useOperationGuard(ativo);
  return <a href="/kanban">Kanban</a>;
}

describe('useOperationGuard (A.18.136)', () => {
  it('segura clique em link interno enquanto a leitura roda', async () => {
    const user = userEvent.setup();
    render(<Comando ativo />);

    await user.click(screen.getByText('Kanban'));

    expect(toastInfo).toHaveBeenCalledWith(
      expect.stringMatching(/leitura está sendo gravada/i),
    );
  });

  it('libera a navegacao quando nada esta em andamento', async () => {
    toastInfo.mockClear();
    const user = userEvent.setup();
    render(<Comando ativo={false} />);

    await user.click(screen.getByText('Kanban'));

    expect(toastInfo).not.toHaveBeenCalled();
  });

  it('pede confirmacao ao fechar ou recarregar a aba', () => {
    render(<Comando ativo />);

    const evento = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(evento);

    expect(evento.defaultPrevented).toBe(true);
  });
});
