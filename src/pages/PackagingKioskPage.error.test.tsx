import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

const refetch = vi.fn();
const estado = { comErro: true };

vi.mock('@/features/packaging/hooks/usePackagingQueue', () => ({
  usePackagingQueue: () => ({
    data: [],
    isLoading: false,
    error: estado.comErro ? new Error('Failed to fetch') : null,
    refetch,
  }),
}));
vi.mock('@/features/packaging/hooks/usePackagingSettings', () => ({
  usePackagingSettings: () => ({ data: undefined }),
  computeSla: () => ({ status: 'ok', hoursLeft: 10 }),
}));
vi.mock('@/features/packaging/hooks/usePackagingSlaOverrides', () => ({
  usePackagingSlaOverrides: () => ({ data: undefined }),
}));
vi.mock('@/features/packaging/services/packagingService', () => ({
  packagingService: { triageTask: vi.fn(), finishTask: vi.fn() },
}));
vi.mock('@/features/packaging/components/SlaBadge', () => ({ SlaBadge: () => null }));

import PackagingKioskPage from './PackagingKioskPage';

const renderizar = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <PackagingKioskPage />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('PackagingKioskPage — falha de leitura (etapa 294)', () => {
  beforeEach(() => {
    refetch.mockReset();
    estado.comErro = true;
  });

  // No chão de fábrica, "Fila zerada" com visto verde quando a consulta falhou
  // faz o operador parar de trabalhar achando que não há tarefa.
  it('não diz "Fila zerada" quando a leitura falhou', () => {
    renderizar();

    expect(screen.getByText('Não foi possível carregar a fila')).toBeInTheDocument();
    expect(screen.queryByText('Fila zerada')).toBeNull();
  });

  it('o botão de tentar de novo relê a fila', () => {
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('sem erro e sem tarefa, volta a dizer que a fila está zerada', () => {
    estado.comErro = false;
    renderizar();

    expect(screen.getByText('Fila zerada')).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar a fila')).toBeNull();
  });
});
