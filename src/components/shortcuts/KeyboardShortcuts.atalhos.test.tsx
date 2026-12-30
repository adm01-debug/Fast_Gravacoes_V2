import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as React from 'react';

vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyGuard: () => ({ confirmIfDirty: (fn: () => void) => fn() }) }));

import { KeyboardShortcutsProvider, useRegisterShortcut } from './KeyboardShortcuts';

function TelaComAtalho({ onAbrir }: { onAbrir: () => void }) {
  useRegisterShortcut({ keys: ['x'], description: 'Abrir painel X', category: 'view', action: onAbrir });
  return <p>tela</p>;
}

const montar = (children: React.ReactNode) =>
  render(
    <MemoryRouter>
      <KeyboardShortcutsProvider>{children}</KeyboardShortcutsProvider>
    </MemoryRouter>
  );

describe('KeyboardShortcuts — atalho registrado pela tela (A.8.40)', () => {
  it('a tecla registrada dispara a acao', () => {
    const abrir = vi.fn();
    montar(<TelaComAtalho onAbrir={abrir} />);

    fireEvent.keyDown(window, { key: 'x' });

    expect(abrir).toHaveBeenCalledTimes(1);
  });
});

describe('KeyboardShortcuts — Esc fecha a camada aberta (A.18.91/A.18b.1)', () => {
  it('Esc dispensa o dialog aberto em vez de nao fazer nada', () => {
    montar(
      <div role="dialog" data-state="open" data-testid="dialogo">
        conteudo
      </div>
    );

    const dialogo = screen.getByTestId('dialogo');
    const ouviu = vi.fn();
    dialogo.addEventListener('keydown', ouviu);

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(ouviu).toHaveBeenCalledTimes(1);
    expect((ouviu.mock.calls[0][0] as KeyboardEvent).key).toBe('Escape');
  });
});