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

vi.mock('@/features/production', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useOperatorProductivity: () => ({
      operators: [],
      overallStats: { averageEfficiency: 0, totalJobsCompleted: 0, totalPiecesProduced: 0, averageLossRate: 0, topPerformer: null },
      isLoading: false,
      error: new Error('Failed to fetch'),
    }),
    useOperatorEvolution: () => ({ evolutionData: [], overallDailyData: [], isLoading: false, error: null }),
    useOperatorGoals: () => ({ goals: [], activeGoals: [], getGoalsByOperator: () => [] }),
  };
});
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));

import OperatorProductivityPage from './OperatorProductivityPage';

describe('OperatorProductivityPage — falha de leitura (etapa 168)', () => {
  // Sem este ramo, os cards renderizavam com eficiência 0% e zero peças, o que
  // o gestor lê como "ninguém produziu" em vez de "o dado não chegou".
  it('mostra o erro em vez de zerar a produtividade quando a leitura falha', () => {
    render(
<<<<<<< HEAD
      <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter>
            <OperatorProductivityPage />
          </MemoryRouter>
        </QueryClientProvider>
<<<<<<< HEAD
      </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
    );

    expect(screen.getByText('Não foi possível carregar a produtividade')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
  });
});