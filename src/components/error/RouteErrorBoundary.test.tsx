import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { RouteErrorBoundary } from './RouteErrorBoundary';

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

function Quebra({ explodir }: { explodir: boolean }) {
  if (explodir) throw new Error('falha simulada na tela');
  return <p>conteudo da tela</p>;
}

describe('RouteErrorBoundary (A.18.51)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mostra a tela normal quando nada quebrou', () => {
    render(
      <RouteErrorBoundary resetKey="/kanban">
        <Quebra explodir={false} />
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('conteudo da tela')).toBeTruthy();
  });

  it('troca a tela quebrada por aviso com Voltar e Tentar de novo sem derrubar o app', () => {
    render(
      <RouteErrorBoundary resetKey="/kanban">
        <Quebra explodir />
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('Esta tela não carregou')).toBeTruthy();
    expect(screen.getByText('falha simulada na tela')).toBeTruthy();
    expect(screen.getByRole('button', { name: /voltar/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /tentar de novo/i })).toBeTruthy();
  });

  it('mudar de rota limpa o erro da rota anterior', () => {
    const { rerender } = render(
      <RouteErrorBoundary resetKey="/kanban">
        <Quebra explodir />
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('Esta tela não carregou')).toBeTruthy();
    rerender(
      <RouteErrorBoundary resetKey="/pending">
        <Quebra explodir={false} />
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('conteudo da tela')).toBeTruthy();
  });

  it('Tentar de novo remonta a tela', () => {
    let deveQuebrar = true;
    function Instavel() {
      if (deveQuebrar) throw new Error('primeira tentativa');
      return <p>carregou na segunda</p>;
    }
    render(
      <RouteErrorBoundary resetKey="/kanban">
        <Instavel />
      </RouteErrorBoundary>,
    );
    deveQuebrar = false;
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    expect(screen.getByText('carregou na segunda')).toBeTruthy();
  });
});
