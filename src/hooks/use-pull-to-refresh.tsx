import { useState, useRef, useCallback, useEffect } from 'react';

interface UsePullToRefreshOptions {
  onRefresh: () => Promise<void> | void;
  threshold?: number;
  disabled?: boolean;
  hapticFeedback?: boolean;
}

interface UsePullToRefreshReturn<T extends HTMLElement> {
  ref: React.RefObject<T>;
  pulling: boolean;
  refreshing: boolean;
  pullDistance: number;
  progress: number;
}

/**
 * Devolve o elemento que de fato rola a partir de `element`.
 *
 * O div do puxe-para-atualizar tem `overflow-y-auto`, mas sem altura própria
 * ele cresce com o conteúdo e nunca rola: o `scrollTop` dele fica sempre 0.
 * Quem rola é um ancestral (nesta aplicação o `main#main-content-scroll` do
 * MainLayout). Olhar o elemento errado liberava o gesto em qualquer posição de
 * rolagem, e o arrasto para baixo no meio da lista disparava a atualização.
 */
function resolveScroller(element: HTMLElement | null): HTMLElement | null {
  let node: HTMLElement | null = element;
  while (node) {
    const { overflowY } = window.getComputedStyle(node);
    const rolavel = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
    if (rolavel && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

export function usePullToRefresh<T extends HTMLElement = HTMLDivElement>({
  onRefresh,
  threshold = 80,
  disabled = false,
  hapticFeedback = false,
}: UsePullToRefreshOptions): UsePullToRefreshReturn<T> {
  const ref = useRef<T>(null);
  const [pulling, setPulling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);

  const startYRef = useRef(0);
  const currentYRef = useRef(0);

  const progress = Math.min(pullDistance / threshold, 1);

  // O gesto só vale no topo do conteúdo: o gate olha o scroller real, não o
  // próprio div do puxe-para-atualizar, que não rola.
  // Parte do ponto tocado: uma lista rolavel dentro da pagina tambem precisa
  // estar no topo, senao voltar a lista disparava a atualizacao.
  const noTopo = useCallback((alvo: EventTarget | null) => {
    if (!ref.current) return false;
    let node: HTMLElement | null = alvo instanceof Element ? (alvo as HTMLElement) : ref.current;
    while (node) {
      const scroller = resolveScroller(node);
      if (!scroller) return true;
      if (scroller.scrollTop > 0) return false;
      node = scroller.parentElement;
    }
    return true;
  }, []);

  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (disabled || refreshing) return;
    if (!noTopo(e.target)) return;

    startYRef.current = e.touches[0].clientY;
    currentYRef.current = startYRef.current;
  }, [disabled, refreshing, noTopo]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (disabled || refreshing) return;
    if (!noTopo(e.target)) return;

    currentYRef.current = e.touches[0].clientY;
    const distance = Math.max(0, currentYRef.current - startYRef.current);

    if (distance > 0) {
      setPulling(true);
      // Apply resistance
      const resistedDistance = distance * 0.5;
      setPullDistance(resistedDistance);

      // Haptic feedback when reaching threshold
      if (hapticFeedback && resistedDistance >= threshold && pullDistance < threshold) {
        if ('vibrate' in navigator) {
          navigator.vibrate(10);
        }
      }
    }
  }, [disabled, refreshing, threshold, pullDistance, hapticFeedback, noTopo]);

  const handleTouchEnd = useCallback(async () => {
    if (disabled || refreshing) return;

    setPulling(false);

    if (pullDistance >= threshold) {
      setRefreshing(true);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
      }
    }

    setPullDistance(0);
  }, [disabled, refreshing, pullDistance, threshold, onRefresh]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    element.addEventListener('touchstart', handleTouchStart, { passive: true });
    element.addEventListener('touchmove', handleTouchMove, { passive: true });
    element.addEventListener('touchend', handleTouchEnd);

    return () => {
      element.removeEventListener('touchstart', handleTouchStart);
      element.removeEventListener('touchmove', handleTouchMove);
      element.removeEventListener('touchend', handleTouchEnd);
    };
  }, [handleTouchStart, handleTouchMove, handleTouchEnd]);

  return {
    ref,
    pulling,
    refreshing,
    pullDistance,
    progress,
  };
}
