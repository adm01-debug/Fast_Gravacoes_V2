import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A.18.61 — o indicador do gesto de Voltar so acende com o dedo na borda
 * (o hook zera o estado fora dela) e mostra o nome da tela de destino
 * (rotulo vindo de ROUTE_LABELS via MainLayout).
 */
const ler = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('A.18.61 — indicador de swipe com borda e destino', () => {
  const hook = ler('src/hooks/use-swipe-gesture.tsx');
  const layout = ler('src/components/layout/MainLayout.tsx');
  const indicador = ler('src/components/navigation/SwipeIndicator.tsx');

  it('o hook ignora o arrasto para a direita que nao nasceu na borda', () => {
    expect(hook).toMatch(/edgeWidth > 0 && direction === 'right' && touchStart\.current\.x > edgeWidth/);
    expect(hook).toMatch(/swiping: false, direction: null, distance: 0, velocity: 0/);
  });

  it('o MainLayout traduz o destino do Voltar para o nome da tela', () => {
    expect(layout).toMatch(/const \{ voltar, canGoBack, destino: destinoDoVoltar \} = useBackNavigation\(\{ origin: 'swipe' \}\);/);
    expect(layout).toMatch(/routeLabel\(rotaDestinoDoGesto\)/);
    expect(layout).toMatch(/destinationLabel=\{rotuloDestinoDoGesto\}/);
  });

  it('o indicador desenha o nome do destino (padrao Voltar)', () => {
    expect(indicador).toMatch(/destinationLabel = 'Voltar'/);
    expect(indicador).toMatch(/\{destinationLabel\}/);
  });
});
