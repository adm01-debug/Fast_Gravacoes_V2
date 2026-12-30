import type { MachinePrediction, PredictionHistory } from '@/features/analytics/hooks/useMLPredictions';

// A.4.84: a seta de tendência do gráfico de risco era decidida só pela foto do
// momento (o comentário no código dizia "simulated - would use historical
// data"). Com o histórico de previsões ela compara o agora com a última leitura
// registrada dentro da janela.

export const JANELA_TENDENCIA_HORAS = 24;

export interface TendenciaRisco {
  direcao: 'alta' | 'queda' | 'estavel' | 'sem-historico';
  variacaoPontos: number | null;
  referenciaEm: string | null;
}

/**
 * Compara a parcela de máquinas em alto risco (>= 60) agora com a última
 * rodada registrada em `prediction_history` dentro da janela. Sem histórico
 * confiável devolve 'sem-historico' — a tela então não afirma tendência.
 */
export function calcularTendenciaRisco(
  predictions: MachinePrediction[],
  history: PredictionHistory[] | undefined,
  agora: number = Date.now(),
): TendenciaRisco {
  if (predictions.length === 0) return { direcao: 'sem-historico', variacaoPontos: null, referenciaEm: null };

  const limite = agora - JANELA_TENDENCIA_HORAS * 60 * 60 * 1000;
  const recentes = (history ?? [])
    .filter((h) => {
      const t = Date.parse(h.created_at);
      return Number.isFinite(t) && t >= limite && t <= agora;
    })
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  const referencia = recentes[0];
  if (!referencia) return { direcao: 'sem-historico', variacaoPontos: null, referenciaEm: null };

  // Mesma rodada de análise: compara frota com frota, não linha com frota.
  const mesmaRodada = recentes.filter((h) => h.created_at === referencia.created_at);
  if (mesmaRodada.length === 0) return { direcao: 'sem-historico', variacaoPontos: null, referenciaEm: null };

  const antes = (mesmaRodada.filter((h) => Number(h.predicted_risk_score) >= 60).length / mesmaRodada.length) * 100;
  const agoraPct = (predictions.filter((p) => Number(p.risk_score) >= 60).length / predictions.length) * 100;
  const variacao = agoraPct - antes;

  if (Math.abs(variacao) < 1) {
    return { direcao: 'estavel', variacaoPontos: 0, referenciaEm: referencia.created_at };
  }
  return {
    direcao: variacao > 0 ? 'alta' : 'queda',
    variacaoPontos: Number(variacao.toFixed(1)),
    referenciaEm: referencia.created_at,
  };
}
