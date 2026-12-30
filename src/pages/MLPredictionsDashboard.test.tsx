import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import React from 'react';
import MLPredictionsDashboard from './MLPredictionsDashboard';

const refetchAll = vi.fn();

const mlState: Record<string, unknown> = {
  predictions: [],
  predictionHistory: [],
  machines: [],
  stats: { total: 0, critical: 0, high: 0, acknowledged: 0 },
  isLoading: false,
  error: null,
  refetchAll,
  refetch: vi.fn(),
  generatePredictions: vi.fn(),
  acknowledgePrediction: vi.fn(),
  savePredictionAccuracy: { mutate: vi.fn(), isPending: false },
  reopenPredictionAccuracy: { mutate: vi.fn(), isPending: false },
  getRiskLevel: () => ({ label: 'Mínimo', color: 'outline' }),
  getPredictionTypeLabel: (t: string) => t,
};

vi.mock('@/features/analytics/hooks/useMLPredictions', () => ({ useMLPredictions: () => mlState }));
vi.mock('@/features/notifications', () => ({ useMLPredictionNotifications: () => undefined }));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ role: 'coordinator' }) }));
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/ml/MLPredictionCard', () => ({ MLPredictionCard: () => null }));
vi.mock('@/components/ml/MLRiskDistributionChart', () => ({ MLRiskDistributionChart: () => <div data-testid="ml-risk-chart" /> }));
vi.mock('@/components/ml/MLNotificationSettings', () => ({ MLNotificationSettings: () => null }));

const renderPage = () => render(<HelmetProvider><MLPredictionsDashboard /></HelmetProvider>);

describe('MLPredictionsDashboard — estado de erro (etapa 167)', () => {
  beforeEach(() => {
    refetchAll.mockClear();
    mlState.error = null;
    mlState.isLoading = false;
  });

  it('mostra bloco de erro no lugar das previsoes quando a leitura falha', () => {
    mlState.error = new Error('falha de leitura');
    renderPage();

    expect(screen.getByText('Não foi possível carregar as previsões')).toBeInTheDocument();
    expect(screen.queryByTestId('ml-risk-chart')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(refetchAll).toHaveBeenCalledTimes(1);
  });

  it('sem erro mantem a tela de previsoes, mesmo sem nenhum risco', () => {
    renderPage();

    expect(screen.queryByText('Não foi possível carregar as previsões')).not.toBeInTheDocument();
    expect(screen.getByTestId('ml-risk-chart')).toBeInTheDocument();
  });
});
