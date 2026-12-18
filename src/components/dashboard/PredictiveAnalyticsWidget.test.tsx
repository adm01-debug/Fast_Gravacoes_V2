import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PredictiveAnalyticsWidget } from './PredictiveAnalyticsWidget';
import { useMLPredictions } from '@/features/analytics/hooks/useMLPredictions';

const navigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}));

vi.mock('@/features/analytics/hooks/useMLPredictions', () => ({
  useMLPredictions: vi.fn(),
}));

const previsao = (id: string, risco: number) => ({
  id,
  machine_id: `maq-${id}`,
  prediction_type: 'failure_risk',
  risk_score: risco,
  confidence: 90,
  recommendations: ['Revisar rolamentos'],
  machine: { id: `maq-${id}`, name: `Máquina ${id}`, code: `M${id}` },
});

function mockarHook(quantidade: number) {
  const predictions = Array.from({ length: quantidade }, (_, i) => previsao(String(i + 1), 70));
  vi.mocked(useMLPredictions).mockReturnValue({
    predictions,
    stats: { highRisk: 0, avgConfidence: 90 },
    isLoading: false,
    getRiskLevel: () => ({ label: 'Alto', color: 'destructive' }),
    getPredictionTypeLabel: () => 'Risco de Falha',
  } as unknown as ReturnType<typeof useMLPredictions>);
}

describe('PredictiveAnalyticsWidget — botão "Ver todas as previsões" (etapa 175)', () => {
  beforeEach(() => {
    navigate.mockClear();
  });

  it('leva para o painel de previsões ML ao clicar', () => {
    mockarHook(5);
    render(<PredictiveAnalyticsWidget />);

    const botao = screen.getByRole('button', { name: /Ver todas as 5 previsões/i });
    fireEvent.click(botao);

    expect(navigate).toHaveBeenCalledWith('/ml-predictions');
  });

  it('não renderiza o botão quando há 3 previsões ou menos', () => {
    mockarHook(3);
    render(<PredictiveAnalyticsWidget />);

    expect(screen.queryByRole('button', { name: /Ver todas/i })).toBeNull();
  });
});
