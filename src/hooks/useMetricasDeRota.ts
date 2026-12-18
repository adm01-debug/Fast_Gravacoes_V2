import { useEffect } from 'react';
import { medirTempoAtePrimeiraAcao, registrarClique } from '@/lib/navTelemetry';

const MARCA_INICIO = 'rota:inicio';

const EVENTOS_DE_ACAO = ['pointerdown', 'keydown', 'input', 'touchstart'] as const;

/**
 * A.23.20/A.23.23 — métricas de interação por rota.
 *
 * - Marca o instante em que a rota apareceu e fecha a medição "tempo até a
 *   primeira ação" na primeira interação do usuário.
 * - Alimenta o detector de rage click (A.23.23).
 *
 * Roda só no navegador; em teste (jsdom) `performance` existe, então a
 * medição acontece de verdade em vez de ser simulada.
 */
export function useMetricasDeRota(pathname: string) {
  useEffect(() => {
    if (typeof performance === 'undefined') return;

    performance.mark(MARCA_INICIO);
    let medido = false;

    const fecharMedicao = () => {
      if (medido) return;
      medido = true;
      performance.measure('tempo-ate-1a-acao', MARCA_INICIO);
      const [medicao] = performance.getEntriesByName('tempo-ate-1a-acao', 'measure').slice(-1);
      medirTempoAtePrimeiraAcao(pathname, medicao?.duration ?? 0);
      performance.clearMarks(MARCA_INICIO);
      performance.clearMeasures('tempo-ate-1a-acao');
      for (const evento of EVENTOS_DE_ACAO) window.removeEventListener(evento, fecharMedicao, true);
    };

    for (const evento of EVENTOS_DE_ACAO) window.addEventListener(evento, fecharMedicao, true);

    const aoClicar = (evento: PointerEvent) => registrarClique(evento);
    window.addEventListener('pointerdown', aoClicar, true);

    return () => {
      for (const evento of EVENTOS_DE_ACAO) window.removeEventListener(evento, fecharMedicao, true);
      window.removeEventListener('pointerdown', aoClicar, true);
    };
  }, [pathname]);
}
