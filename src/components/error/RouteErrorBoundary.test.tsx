import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { RouteErrorBoundary } from './RouteErrorBoundary';

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

function renderComProvider(ui: React.ReactElement, client = new QueryClient()) {
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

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
    renderComProvider(
      <RouteErrorBoundary resetKey="/kanban">
        <Quebra explodir={false} />
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('conteudo da tela')).toBeTruthy();
  });

  it('troca a tela quebrada por aviso com Voltar e Tentar de novo sem derrubar o app', () => {
    renderComProvider(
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
    const client = new QueryClient();
    const { rerender } = renderComProvider(
      <RouteErrorBoundary resetKey="/kanban">
        <Quebra explodir />
      </RouteErrorBoundary>,
      client,
    );
    expect(screen.getByText('Esta tela não carregou')).toBeTruthy();
    rerender(
      <QueryClientProvider client={client}>
        <RouteErrorBoundary resetKey="/pending">
          <Quebra explodir={false} />
        </RouteErrorBoundary>
      </QueryClientProvider>,
    );
    expect(screen.getByText('conteudo da tela')).toBeTruthy();
  });

  it('Tentar de novo remonta a tela', () => {
    let deveQuebrar = true;
    function Instavel() {
      if (deveQuebrar) throw new Error('primeira tentativa');
      return <p>carregou na segunda</p>;
    }
    renderComProvider(
      <RouteErrorBoundary resetKey="/kanban">
        <Instavel />
      </RouteErrorBoundary>,
    );
    deveQuebrar = false;
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    expect(screen.getByText('carregou na segunda')).toBeTruthy();
  });

  it('Tentar de novo zera as consultas que falharam, sem recarregar a pagina', () => {
    const client = new QueryClient();
    const resetSpy = vi.spyOn(client, 'resetQueries');
    renderComProvider(
      <RouteErrorBoundary resetKey="/kanban">
        <Quebra explodir />
      </RouteErrorBoundary>,
      client,
    );
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    expect(resetSpy).toHaveBeenCalled();
  });
});
