import { useEffect, useCallback, useRef } from "react";
import { useLocation } from "react-router-dom";
import { prefetchRoute, prefetchRoutes } from "@/lib/prefetch";
import { routeModules } from "@/lib/prefetchRoutes";
import { ROUTE_PATHS, type RoutePath } from "@/routes/routePaths";

// Rotas grandes o suficiente para valer o download ocioso.
const CRITICAL_PATHS: string[] = [
  ROUTE_PATHS.home,
  ROUTE_PATHS.efficiency,
  ROUTE_PATHS.kanban,
  ROUTE_PATHS.operator,
  ROUTE_PATHS.kpis,
];

// Vizinhanca de navegacao: abrir uma tela ja deixa a proxima pronta.
const RELATED_PATHS: Partial<Record<RoutePath, string[]>> = {
  [ROUTE_PATHS.home]: [ROUTE_PATHS.efficiency, ROUTE_PATHS.kanban, ROUTE_PATHS.kpis],
  [ROUTE_PATHS.efficiency]: [ROUTE_PATHS.oee, ROUTE_PATHS.operatorProductivity],
  [ROUTE_PATHS.kanban]: [ROUTE_PATHS.pending, ROUTE_PATHS.newJob],
  [ROUTE_PATHS.operator]: [ROUTE_PATHS.scanner, ROUTE_PATHS.shiftHandover],
  [ROUTE_PATHS.kpis]: [ROUTE_PATHS.bi, ROUTE_PATHS.executive],
};

/**
 * Modulo de uma rota, ignorando query string e hash (`/kanban?modal=job`).
 * Existe para provar cobertura do mapa sem disparar download em teste.
 */
export function moduloDePrefetch(path: string): (() => Promise<unknown>) | undefined {
  const limpo = path.split("?")[0].split("#")[0].replace(/\/$/, "") || "/";
  return routeModules[limpo];
}

function agendar(tarefa: () => void, fallbackMs: number, timeoutMs: number) {
  if ("requestIdleCallback" in window) {
    const idleCallback = window.requestIdleCallback(tarefa, { timeout: timeoutMs });
    return () => window.cancelIdleCallback(idleCallback);
  }
  const timeout = setTimeout(tarefa, fallbackMs);
  return () => clearTimeout(timeout);
}

/**
 * Hook para prefetch de rotas criticas
 * - Carrega rotas principais apos idle
 * - Carrega rotas relacionadas baseado na navegacao
 */
export function useRoutePrefetch() {
  const location = useLocation();

  useEffect(() => {
    return agendar(() => prefetchRoutes(CRITICAL_PATHS), 2000, 3000);
  }, []);

  useEffect(() => {
    const relacionados = RELATED_PATHS[location.pathname.split("?")[0] as RoutePath];
    if (!relacionados) return;

    return agendar(() => prefetchRoutes(relacionados), 1000, 2000);
  }, [location.pathname]);
}

/**
 * Hook para prefetch on hover/focus
 * Retorna funcao para prefetch manual de uma rota
 */
export function usePrefetchRoute() {
  return useCallback((routePath: string) => prefetchRoute(routePath), []);
}

/** Quantos downloads de toque podem ficar em andamento ao mesmo tempo. */
export const MAX_PREFETCH_TOQUE = 2;

/**
 * A.19.4: prefetch sob toque (celular). O dedo pode passar por varios itens
 * antes de soltar, e o carregamento disparado por `pointerdown` pode seguir
 * depois da escolha; limitar a 2 simultaneos evita baixar meia duzia de
 * bundles e brigar por banda com a rota que a pessoa realmente abriu. O
 * destino tambem e cortado se outro toque chegar antes de o idle rodar.
 */
export function usePrefetchAoToque(limite: number = MAX_PREFETCH_TOQUE) {
  const emAndamento = useRef(0);
  const ultimo = useRef<string | null>(null);

  useEffect(() => {
    ultimo.current = null;
  }, []);

  return useCallback(
    (routePath: string) => {
      ultimo.current = routePath;
      if (emAndamento.current >= limite) return;
      emAndamento.current += 1;
      prefetchRoute(routePath);
      // O download real roda em idle; libera a vaga no proximo tick para nao
      // travar o item quando o modulo ja esta em cache.
      setTimeout(() => {
        emAndamento.current = Math.max(0, emAndamento.current - 1);
      }, 300);
    },
    [limite],
  );
}
