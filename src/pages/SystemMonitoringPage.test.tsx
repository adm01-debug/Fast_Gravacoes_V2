import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import SystemMonitoringPage from './SystemMonitoringPage';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;

const refetch = vi.fn();

const monitoringState: Record<string, unknown> = {
  data: {
    rlsViolations: [],
    apiErrors: [],
    slowQueries: [],
    failedLogins: [],
    totals: { rls: 0, apiErrors: 0, slowQueries: 0, failedLogins: 0, avgQueryMs: 0 },
    timeline: [],
  },
  isLoading: false,
  isFetching: false,
  error: null,
  refetch,
};

vi.mock('@/features/admin/hooks/useMonitoringData', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useMonitoringData: () => monitoringState };
});
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/features/auth', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useAuth: () => ({ user: { id: 'u1', email: 'admin@example.com' }, session: null, loading: false }),
    useRBAC: () => ({ hasPermission: () => true, role: 'admin', isLoading: false }),
  };
});

describe('SystemMonitoringPage — estado de erro (etapa 169)', () => {
  beforeEach(() => {
    refetch.mockClear();
    monitoringState.error = null;
  });

  it('mostra bloco de erro em vez de zero em falha de RLS e erro de API', () => {
    monitoringState.error = new Error('falha de leitura');
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
        <SystemMonitoringPage />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Não foi possível carregar o monitoramento')).toBeInTheDocument();
    expect(screen.queryByText('Monitoramento do Sistema')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('sem erro mantem a tela de monitoramento', () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
        <SystemMonitoringPage />
      </QueryClientProvider>,
    );

    expect(screen.queryByText('Não foi possível carregar o monitoramento')).not.toBeInTheDocument();
    expect(screen.getByText('Monitoramento do Sistema')).toBeInTheDocument();
  });
});
