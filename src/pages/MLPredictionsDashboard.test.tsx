import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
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

const renderPage = () => render(<MemoryRouter><MLPredictionsDashboard /></MemoryRouter>);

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

// A.11.35: a versao do modelo tem que vir da previsao carregada, nao de texto fixo.
describe('MLPredictionsDashboard — versao do modelo', () => {
  beforeEach(() => {
    mlState.error = null;
    mlState.isLoading = false;
    mlState.predictions = [];
  });

  it('mostra a versao gravada na previsao carregada', () => {
    mlState.predictions = [
      {
        id: 'p1',
        machine_id: 'm1',
        prediction_type: 'failure_risk',
        risk_score: 30,
        confidence: 80,
        predicted_failure_date: null,
        factors: [],
        recommendations: [],
        model_version: 'heuristica-metricas',
        is_active: true,
        acknowledged_by: null,
        acknowledged_at: null,
        created_at: '2026-12-01T00:00:00Z',
        expires_at: '2026-12-31T00:00:00Z',
      },
    ];
    renderPage();

    expect(screen.getByText(/Versão: heuristica-metricas/)).toBeInTheDocument();
    expect(screen.queryByText(/v1\.0-lovable-ai/)).not.toBeInTheDocument();
  });

  it('nao anuncia versao quando nao ha previsao', () => {
    renderPage();
    expect(screen.getByText(/Versão: nenhuma previsão carregada/)).toBeInTheDocument();
  });
});
