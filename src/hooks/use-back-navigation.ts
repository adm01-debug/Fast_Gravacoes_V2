import { useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { paiDaRota } from '@/lib/navHierarchy';
import { useSmartBack } from '@/hooks/use-smart-back';
import { useDirtyGuard } from '@/contexts/DirtyFormContext';
import { hasActiveDialogSentinel } from '@/components/navigation/DialogHistoryGuard';
import { trackNavBack, trackDeepLinkExit } from '@/lib/navTelemetry';
import type { NavBackVia } from '@/lib/navTelemetry';
import { scannerReturnPath } from '@/hooks/scannerReturnPath';

interface UseBackNavigationOptions {
  /** Sobrescreve o pai lógico da rota (src/lib/navHierarchy.ts). */
  fallbackTo?: string;
  /** Origem usada na telemetria de "Voltar" (botão, tecla, gesto…). */
  origin?: NavBackVia;
}

/**
 * A.18.25/A.18.26/A.18.27: a sequência de "Voltar" (sentinela de diálogo →
 * confirmação de formulário sujo → histórico interno ou pai lógico da rota →
 * telemetria) vivia copiada à mão em BackButton, MainLayout, Breadcrumbs,
 * MobileHeader e nos atalhos de teclado. Uma cópia sem a sentinela ou sem o
 * `confirmIfDirty` fazia o Voltar perder a edição; outra contava saída de
 * deep-link antes da confirmação. Aqui fica a única implementação.
 */
/** Aceita so rota interna em `location.state.from` (evita open redirect). */
function origemInterna(state: unknown): string | undefined {
  if (!state || typeof state !== 'object') return undefined;
  const from = (state as { from?: unknown }).from;
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return undefined;
  return from;
}

export function useBackNavigation({
  fallbackTo,
  origin = 'button',
}: UseBackNavigationOptions = {}) {
  const location = useLocation();
  // A.6.7: quem chegou pelo QR do scanner carrega `origem=/scanner`; o Voltar
  // devolve o operador ao leitor (e a OS seguinte) em vez da rota pai.
  // A.18.142: a paleta de busca marca a tela de destino com `state.from`
  // (caminho + query de onde o usuario saiu). Depois de recarregar a pagina o
  // historico interno se perde; o Voltar usa essa origem em vez do pai logico.
  const origemDaBusca = origemInterna(location.state);
  const destino = fallbackTo
    ?? scannerReturnPath(new URLSearchParams(location.search))
    ?? origemDaBusca
    ?? paiDaRota(location.pathname);
  const { canGoBack, goBack } = useSmartBack(destino);
  const { confirmIfDirty } = useDirtyGuard();

  const voltar = useCallback(() => {
    // Com diálogo aberto o Voltar só consome a sentinela: pedir
    // "descartar alterações?" aqui seria enganoso, porque sair sem salvar
    // não sairia da página.
    if (hasActiveDialogSentinel()) {
      goBack();
      return;
    }
    confirmIfDirty(() => {
      // A saída de deep-link só conta quando realmente acontece — antes da
      // confirmação um "Continuar editando" viraria métrica falsa.
      if (!canGoBack) trackDeepLinkExit(location.pathname);
      trackNavBack(origin, canGoBack ? 'history' : 'fallback');
      goBack();
    });
  }, [goBack, canGoBack, confirmIfDirty, location.pathname, origin]);

  return { voltar, canGoBack, destino };
}
