import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt-BR' } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

const refetchAll = vi.fn();
const estado = { comErro: true };

vi.mock('@/hooks/useGamification', () => ({
  useGamification: () => ({
    rankings: [],
    achievements: [],
    rewards: [],
    balance: 0,
    isLoading: false,
    error: estado.comErro ? new Error('Failed to fetch') : null,
    refetchAll,
    periodStart: new Date('2026-12-01'),
    periodEnd: new Date('2026-12-31'),
    redeemReward: { mutate: vi.fn() },
    redemptionsQuery: { data: [] },
    calculateRankings: vi.fn(),
    isCalculating: false,
  }),
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'u1' }, isAdmin: false, isCoordinator: false, role: 'operator' }),
  useRBAC: () => ({ isAdmin: false, isCoordinator: false, isManager: false, role: 'operator' }),
}));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }: React.PropsWithChildren) => <div>{children}</div> }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/hooks/useBreadcrumbs', () => ({ useBreadcrumbs: () => ({ setBreadcrumbs: vi.fn() }) }));

import GamificationPage from './GamificationPage';

const renderizar = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <GamificationPage />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('GamificationPage — falha de leitura (etapa 080)', () => {
  beforeEach(() => {
    refetchAll.mockReset();
    estado.comErro = true;
  });

  // Saldo 0 e ranking vazio por falha de rede fazem o operador concluir que
  // perdeu os pontos dele.
  it('mostra o erro em vez de saldo zero e ranking vazio', () => {
    renderizar();

    expect(screen.getByText('Não foi possível carregar o ranking')).toBeInTheDocument();
    expect(screen.getByText(/seus pontos continuam no sistema/i)).toBeInTheDocument();
  });

  it('o botão de tentar de novo relê as quatro consultas', () => {
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    expect(refetchAll).toHaveBeenCalledTimes(1);
  });

  it('sem erro, a tela normal volta a aparecer', () => {
    estado.comErro = false;
    renderizar();

    expect(screen.queryByText('Não foi possível carregar o ranking')).toBeNull();
  });
});
