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

/** Metas de página por chave: `description`, `og:title`, `og:description`... */
export type MetasDePagina = Record<string, string>;

/**
 * A.18b.61: até aqui o título da página era escrito por três mecanismos
 * diferentes — `usePageTitle` (rota), `react-helmet-async` em 13 telas e
 * `document.title` na mão (3 telas). Dependendo da ordem de montagem o título
 * final variava, e as telas que usavam Helmet não anunciavam a troca para
 * leitor de tela. Este hook passa a ser o único caminho: título + meta tags +
 * anúncio de acessibilidade. O `react-helmet-async` saiu do projeto: a última
 * tela que o usava (Manutenção Autônoma) passou a chamar este hook.
 */
function aplicarMeta(chave: string, valor: string) {
  const atributo = chave.startsWith('og:') || chave.startsWith('twitter:') ? 'property' : 'name';
  let elemento = document.head.querySelector<HTMLMetaElement>(`meta[${atributo}="${chave}"]`);
  if (!elemento) {
    elemento = document.createElement('meta');
    elemento.setAttribute(atributo, chave);
    document.head.appendChild(elemento);
  }
  elemento.setAttribute('content', valor);
}

/**
 * Sets document.title based on current route.
 * Usage: call once in AppRoutes or in a layout component.
 */
export function usePageTitle(customTitle?: string, meta?: MetasDePagina) {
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
  const metasSerializadas = meta ? JSON.stringify(meta) : '';

  useEffect(() => {
    const nome = customTitle ?? ROUTE_TITLES[location.pathname];
    // Telas que já escrevem a marca no título (ex.: "FAST GRAVAÇÕES | OEE") não
    // recebem o sufixo de novo.
    const completo = nome
      ? new RegExp(APP_NAME, 'i').test(nome)
        ? nome
        : `${nome} | ${APP_NAME}`
      : APP_NAME;
    document.title = completo;
    if (nome) announce(nome);
  }, [location.pathname, customTitle, announce]);

  useEffect(() => {
    if (!metasSerializadas) return;
    const metas = JSON.parse(metasSerializadas) as MetasDePagina;
    for (const [chave, valor] of Object.entries(metas)) aplicarMeta(chave, valor);
  }, [metasSerializadas]);
}