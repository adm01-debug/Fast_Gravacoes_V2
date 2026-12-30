import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { routeLabel, segmentLabel } from '@/lib/routeLabels';

const STORAGE_PREFIX = 'fg:last-visited';

/** Telas que não valem como "onde eu parei" (entrada, login, kiosk). */
const ROTAS_IGNORADAS = ['/', '/auth', '/login', '/reset-password', '/kiosk', '/install'];

export interface LastVisitedRoute {
  path: string;
  label: string;
  at: string;
}

function storageKey(userId?: string | null) {
  return `${STORAGE_PREFIX}:${userId ?? 'anon'}`;
}

export function readableRouteLabel(pathname: string): string {
  const direto = routeLabel(pathname);
  if (direto) return direto;
  const segmentos = pathname.split('/').filter(Boolean);
  if (segmentos.length === 0) return 'Início';
  return segmentLabel(segmentos[segmentos.length - 1]);
}

export function readLastVisited(userId?: string | null): LastVisitedRoute | null {
  try {
    const bruto = localStorage.getItem(storageKey(userId));
    if (!bruto) return null;
    const dado = JSON.parse(bruto) as Partial<LastVisitedRoute>;
    if (!dado || typeof dado.path !== 'string' || !dado.path.startsWith('/')) return null;
    return {
      path: dado.path,
      label: typeof dado.label === 'string' && dado.label ? dado.label : readableRouteLabel(dado.path),
      at: typeof dado.at === 'string' ? dado.at : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeLastVisited(
  userId: string | null | undefined,
  path: string,
  label?: string,
): void {
  try {
    const registro: LastVisitedRoute = {
      path,
      label: label ?? readableRouteLabel(path),
      at: new Date().toISOString(),
    };
    localStorage.setItem(storageKey(userId), JSON.stringify(registro));
  } catch {
    // armazenamento cheio ou bloqueado: retomada simplesmente não é registrada
  }
}

/**
 * A.18.130: registra a última tela visitada (por usuário) para o card
 * "Continuar onde parei" no Dashboard.
 */
export function useTrackLastVisited(userId?: string | null): void {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (ROTAS_IGNORADAS.includes(pathname)) return;
    writeLastVisited(userId, `${pathname}${search}`);
  }, [pathname, search, userId]);
}

/**
 * Lê a última tela visitada e permite limpá-la (ex.: depois de retomar).
 */
export function useLastVisitedRoute(userId?: string | null) {
  // Estado derivado: nada de setState em efeito para ler o armazenamento.
  // `cleared` força o card a sumir depois do descarte até a tela remontar.
  const [cleared, setCleared] = useState(false);
  const lastVisited = useMemo(
    () => (cleared ? null : readLastVisited(userId)),
    [userId, cleared],
  );

  const clearLastVisited = useCallback(() => {
    try {
      localStorage.removeItem(storageKey(userId));
    } catch {
      // sem armazenamento, nada a limpar
    }
    setCleared(true);
  }, [userId]);

  return { lastVisited, clearLastVisited };
}
