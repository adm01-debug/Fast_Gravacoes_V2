import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLiveAnnounce } from '@/components/accessibility/AccessibilityProvider';
import { ROUTE_LABELS } from '@/lib/routeLabels';

const APP_NAME = 'FAST GRAVAÇÕES';

/**
 * Map of route paths to page titles.
 * Supports exact and prefix matching.
 */
const ROUTE_TITLES = ROUTE_LABELS;

/**
 * Sets document.title based on current route.
 * Usage: call once in AppRoutes or in a layout component.
 */
export function usePageTitle(customTitle?: string) {
  const location = useLocation();
  // Etapa 199: o AccessibilityProvider ja estava montado em main.tsx e
  // renderizava as duas live regions, mas NENHUM arquivo chamava `announce` —
  // ou seja, o sistema nao anunciava nada para leitor de tela. Numa aplicacao
  // de pagina unica a troca de rota nao recarrega a pagina, entao o leitor nao
  // percebe que a tela mudou; so o <title> muda, e titulo nao e anunciado.
  // Este e o unico ponto global que roda a cada troca de rota e ja sabe o nome
  // da tela (chamado uma vez, em MainLayout.tsx). Toast nao entra aqui: o
  // Toaster do sonner tem a propria regiao aria-live.
  const announce = useLiveAnnounce();

  useEffect(() => {
    const nome = customTitle ?? ROUTE_TITLES[location.pathname];
    document.title = nome ? `${nome} | ${APP_NAME}` : APP_NAME;
    if (nome) announce(nome);
  }, [location.pathname, customTitle, announce]);
}
