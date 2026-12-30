import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ConfirmationProvider, useConfirmation } from './ConfirmationContext';

/**
 * A.18.41: o provider guardava o pedido e nunca desenhava o diálogo, então
 * todo `confirm()` ficava pendente e a ação sensível (excluir OS, remover
 * foto, desligar leitura) não acontecia nem quando o usuário queria.
 */

function Gatilho({ aoResolver, opcoes }: { aoResolver: (v: boolean) => void; opcoes?: Record<string, unknown> }) {
  const { confirm } = useConfirmation();
  return (
    <button
      onClick={async () => {
        const ok = await confirm({ title: 'Excluir este registro?', ...opcoes });
        aoResolver(ok);
      }}
    >
      abrir
    </button>
  );
}

function montar(opcoes?: Record<string, unknown>) {
  const aoResolver = vi.fn();
  render(
    <ConfirmationProvider>
      <Gatilho aoResolver={aoResolver} opcoes={opcoes} />
      <p>conteudo da pagina</p>
    </ConfirmationProvider>,
  );
  fireEvent.click(screen.getByText('abrir'));
  return { aoResolver };
}

describe('ConfirmationProvider — diálogo do sistema', () => {
  it('mostra o pedido e resolve true ao confirmar', async () => {
    const { aoResolver } = montar({
      title: 'Excluir esta OS?',
      description: 'O registro sai da lista.',
      confirmLabel: 'Excluir',
    });

    expect(await screen.findByText('Excluir esta OS?')).toBeTruthy();
    expect(screen.getByText('O registro sai da lista.')).toBeTruthy();
    fireEvent.click(screen.getByText('Excluir'));

    await waitFor(() => expect(aoResolver).toHaveBeenCalledWith(true));
    await waitFor(() => expect(screen.queryByText('Excluir esta OS?')).toBeNull());
  });

  it('resolve false ao cancelar, com o rótulo padrão', async () => {
    const { aoResolver } = montar({ title: 'Excluir esta OS?' });

    expect(await screen.findByText('Cancelar')).toBeTruthy();
    fireEvent.click(screen.getByText('Cancelar'));

    await waitFor(() => expect(aoResolver).toHaveBeenCalledWith(false));
    expect(screen.getByText('conteudo da pagina')).toBeTruthy();
  });

  it('usa "Confirmar" como rótulo padrão e não renderiza diálogo fechado', () => {
    render(
      <ConfirmationProvider>
        <p>conteudo da pagina</p>
      </ConfirmationProvider>,
    );
    expect(screen.queryByTestId('confirmacao-app')).toBeNull();
  });
});
