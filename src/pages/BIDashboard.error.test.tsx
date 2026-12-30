import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt-BR' } }),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const estado = { comErro: true };

vi.mock('@/features/analytics/hooks/useKPIs', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useKPIs: () => ({
      data: estado.comErro ? null : undefined,
      periodJobs: [],
      isLoading: false,
      error: estado.comErro ? new Error('Failed to fetch') : null,
    }),
  };
});
vi.mock('@/features/production', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useOEE: () => ({ data: undefined, isLoading: false, error: estado.comErro ? new Error('Failed to fetch') : null }),
    useOperators: () => ({ data: [] }),
    useOperatorMachines: () => ({ assignments: [] }),
  };
});
vi.mock('@/features/jobs', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useSchedulingData: () => ({ jobs: [], machines: [], techniques: [], isLoading: false, error: null }),
  };
});
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));

import BIDashboard from './BIDashboard';

const renderizar = () =>
  render(
<<<<<<< HEAD
    <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <BIDashboard />
        </MemoryRouter>
      </QueryClientProvider>
<<<<<<< HEAD
    </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
  );

describe('BIDashboard — falha de leitura (etapa 166)', () => {
  // Sem este ramo, a falha caía no mesmo ramo do carregamento
  // (`!kpis || !oeeData`) e o esqueleto ficava na tela para sempre,
  // como se o sistema ainda estivesse buscando os números.
  it('mostra o erro em vez do esqueleto de carregamento quando a leitura falha', () => {
    estado.comErro = true;
    renderizar();

    expect(screen.getByText('Não foi possível carregar os indicadores')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
  });
});