import * as Sentry from '@sentry/react';

// Mesma condição do init em main.tsx — sem DSN (ou fora de produção) o SDK
// não está inicializado e não há para onde mandar.
const enabled = Boolean(import.meta.env.VITE_SENTRY_DSN) && import.meta.env.PROD;

export type NavBackVia = 'button' | 'swipe' | 'hotkey' | 'breadcrumb' | 'mobile-header';

// A.23.18: o voltar só gerava breadcrumb, e breadcrumb não é contável. A
// contagem vai como métrica do Sentry: mensagem gastaria a cota de erros.

/** A.23.19: voltas seguidas sem navegar para frente. */
let sequenciaDeVoltas = 0;

/** Só para teste: reinicia o estado de módulo entre casos. */
export function resetarMetricasDeNavegacao() {
  sequenciaDeVoltas = 0;
}

export function sequenciaDeVoltasAtual() {
  return sequenciaDeVoltas;
}

export function trackNavBack(via: NavBackVia, to: 'history' | 'fallback') {
  sequenciaDeVoltas += 1;
  if (!enabled) return;
  Sentry.addBreadcrumb({
    category: 'navigation',
    message: `nav.back via=${via} to=${to}`,
    level: 'info',
  });
  // A.23.19: três voltas seguidas sem pageview = o usuário está preso.
  // Emite uma vez por sequência (no terceiro), não a cada clique seguinte.
  if (sequenciaDeVoltas === 3) {
    Sentry.metrics.count('nav.back.streak', 1, { attributes: { via, to } });
    return;
  }
  Sentry.metrics.count('nav.back', 1, { attributes: { via, to } });
}

/** A.23.21 — toda tela de "não encontrado" vira evento contável. */
export function trackNav404(pathname: string) {
  if (!enabled) return;
  Sentry.metrics.count('nav.404', 1, { attributes: { pathname } });
}

/** A.23.24 — abandono por etapa de fluxo (nova ordem, orçamento, etc.). */
export function trackFlowStep(fluxo: string, etapa: number, total: number, rotulo?: string) {
  if (!enabled) return;
  Sentry.addBreadcrumb({
    category: 'flow',
    message: `flow.step ${fluxo} ${etapa}/${total}${rotulo ? ` (${rotulo})` : ''}`,
    level: 'info',
  });
  Sentry.metrics.count('flow.step', 1, {
    attributes: { fluxo, etapa, total, rotulo: rotulo ?? '' },
  });
}

/**
 * A.23.23 — rage click: três cliques no mesmo ponto em menos de 1s indicam
 * botão que parece não responder. A detecção é pura (recebe os cliques) para
 * poder ser testada; `registrarClique` alimenta a janela.
 */
const JANELA_RAGE_MS = 1000;
const DISTANCIA_RAGE_PX = 24;
const INTERVALO_MINIMO_ENTRE_ALERTAS_MS = 5000;

let cliques: { t: number; x: number; y: number }[] = [];
// -Infinity e não 0: `timeStamp` é relativo ao carregamento da página, então
// comparar com 0 engolia os alertas dos primeiros 5s.
let ultimoAlerta = Number.NEGATIVE_INFINITY;

export function detectarRageClick(
  historico: { t: number; x: number; y: number }[],
  agora: number,
): boolean {
  const recentes = historico.filter((c) => agora - c.t <= JANELA_RAGE_MS);
  if (recentes.length < 3) return false;
  const referencia = recentes[recentes.length - 1];
  return recentes.every(
    (c) => Math.abs(c.x - referencia.x) <= DISTANCIA_RAGE_PX && Math.abs(c.y - referencia.y) <= DISTANCIA_RAGE_PX,
  );
}

export function registrarClique(evento: { clientX: number; clientY: number; timeStamp: number }) {
  cliques = [...cliques, { t: evento.timeStamp, x: evento.clientX, y: evento.clientY }].filter(
    (c) => evento.timeStamp - c.t <= JANELA_RAGE_MS,
  );
  if (!detectarRageClick(cliques, evento.timeStamp)) return;
  if (evento.timeStamp - ultimoAlerta < INTERVALO_MINIMO_ENTRE_ALERTAS_MS) return;
  ultimoAlerta = evento.timeStamp;
  if (!enabled) return;
  Sentry.metrics.count('nav.rageclick', 1, {
    attributes: {
      cliques: cliques.length,
      caminho: typeof window !== 'undefined' ? window.location.pathname : '',
      alvo: (evento as { target?: { tagName?: string } }).target?.tagName ?? '',
    },
  });
}

/** Só para teste: zera a janela de cliques e o guarda de intervalo. */
export function resetarDetectorDeCliques() {
  cliques = [];
  ultimoAlerta = Number.NEGATIVE_INFINITY;
}

/**
 * A.23.20 — tempo até a primeira ação em cada tela.
 *
 * `performance.mark` marca a troca de rota; a primeira interação do usuário
 * fecha a medição. Sem isso não há como dizer se a tela demora a ficar
 * utilizável — LCP fala da pintura, não do momento em que dá para agir.
 */
export function medirTempoAtePrimeiraAcao(pathname: string, duracaoMs: number) {
  if (!enabled) return;
  Sentry.addBreadcrumb({
    category: 'navigation',
    message: `nav.firstaction ${pathname} ${Math.round(duracaoMs)}ms`,
    level: 'info',
  });
  Sentry.metrics.distribution('nav.firstaction', Math.round(duracaoMs), {
    unit: 'millisecond',
    attributes: { pathname },
  });
}

export function trackNavEvent(name: string, data?: Record<string, string | number | boolean>) {
  // Navegar para frente quebra a sequência de voltas do A.23.19.
  if (name === 'pageview') sequenciaDeVoltas = 0;
  if (!enabled) return;
  Sentry.addBreadcrumb({
    category: 'navigation',
    message: `${name}${data ? ' ' + JSON.stringify(data) : ''}`,
    level: 'info',
  });
}

export function trackDeepLinkExit(pathname: string) {
  if (!enabled) return;
  Sentry.metrics.count('nav.deeplink.fallback', 1, { attributes: { pathname } });
}
