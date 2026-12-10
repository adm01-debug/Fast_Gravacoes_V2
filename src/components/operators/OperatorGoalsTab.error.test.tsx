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
// Mock acrescentado na integracao: a #567 trouxe `useAuth` para OperatorGoalsTab
// (so o papel exato 'coordinator' gerencia meta — admin nao herda) e este teste
// veio da #525/#542, escritas antes disso.
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: 'coordinator' }) }));

const goalsResult = {
  goals: [],
  activeGoals: [],
  getGoalsByOperator: () => [],
  isLoading: false,
  error: null as Error | null,
};
const evolutionResult = {
  evolutionData: [] as unknown[],
  overallDailyData: [] as unknown[],
  isLoading: false,
  error: null as Error | null,
};

vi.mock('@/features/production', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useOperatorGoals: () => goalsResult,
    useOperatorEvolution: () => evolutionResult,
  };
});

import { OperatorGoalsTab } from './OperatorGoalsTab';

function renderTab() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <OperatorGoalsTab operatorId="op-1" />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('OperatorGoalsTab — falha de leitura das metas', () => {
  it('mostra o erro em vez de "não possui metas" quando a leitura das metas falha', () => {
    goalsResult.error = new Error('Failed to fetch');
    evolutionResult.error = null;

    renderTab();

    expect(screen.getByText('Não foi possível carregar as metas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
    expect(screen.queryByText(/não possui metas definidas/i)).not.toBeInTheDocument();
  });

  it('mostra o erro quando a leitura da evolução falha', () => {
    goalsResult.error = null;
    evolutionResult.error = new Error('Failed to fetch');

    renderTab();

    expect(screen.getByText('Não foi possível carregar as metas')).toBeInTheDocument();
    expect(screen.queryByText(/não possui metas definidas/i)).not.toBeInTheDocument();
  });

  it('mantém o estado vazio quando a leitura funciona e não há metas', () => {
    goalsResult.error = null;
    evolutionResult.error = null;

    renderTab();

    expect(screen.getByText(/não possui metas definidas/i)).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar as metas')).not.toBeInTheDocument();
  });
});
