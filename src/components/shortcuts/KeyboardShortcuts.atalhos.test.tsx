import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import * as React from 'react';

vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyGuard: () => ({ confirmIfDirty: (fn: () => void) => fn() }) }));

const preferencias = vi.hoisted(() => ({ atalhosLigados: true }));
vi.mock('@/contexts/UserPreferencesContext', () => ({
  useUserPreferences: () => ({
    preferences: { shortcutsEnabled: preferencias.atalhosLigados },
    updatePreference: vi.fn(),
  }),
}));

const sessao = vi.hoisted(() => ({ role: 'coordinator' as string | null }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: sessao.role }) }));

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
describe('KeyboardShortcuts — atalhos desligaveis (A.18.109)', () => {
  it('com os atalhos desligados a tecla registrada nao dispara', () => {
    preferencias.atalhosLigados = false;
    const abrir = vi.fn();
    montar(<TelaComAtalho onAbrir={abrir} />);

    fireEvent.keyDown(window, { key: 'x' });

    expect(abrir).not.toHaveBeenCalled();
    preferencias.atalhosLigados = true;
  });

  it('com os atalhos desligados a ajuda com ? continua abrindo', () => {
    preferencias.atalhosLigados = false;
    montar(<p>tela</p>);

    fireEvent.keyDown(window, { key: '?' });

    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    preferencias.atalhosLigados = true;
  });
});

describe('KeyboardShortcuts — atalho que navega respeita o papel (A.18.92)', () => {
  const rota = () => screen.getByTestId('rota').textContent;

  function MostraRota() {
    return <p data-testid="rota">{useLocation().pathname}</p>;
  }

  it('operador digita "n" e continua na tela em que estava', () => {
    sessao.role = 'operator';
    montar(<MostraRota />);

    fireEvent.keyDown(window, { key: 'n' });

    expect(rota()).toBe('/');
    sessao.role = 'coordinator';
  });

  it('coordenacao digita "n" e cai no cadastro de ordem', () => {
    sessao.role = 'coordinator';
    montar(<MostraRota />);

    fireEvent.keyDown(window, { key: 'n' });

    expect(rota()).toBe('/new-job');
  });
});
