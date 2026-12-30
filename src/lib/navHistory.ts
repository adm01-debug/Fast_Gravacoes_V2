import type { NavigationType } from 'react-router-dom';

/**
 * Pilha de location.keys visitadas nesta sessão — mede a profundidade real
 * de histórico INTERNO do app. `location.key !== 'default'` sozinho não
 * basta: um redirect com `replace` (ex.: ProtectedRoute → /auth num
 * deep-link direto) cria key nova mesmo sem nenhuma entrada interna
 * anterior, e voltar nesse caso sairia do app.
 *
 * Atualizado em AnimatedRoutes (e pelo próprio useSmartBack) e lido pelo
 * useSmartBack via useSyncExternalStore.
 */
const stack: string[] = [];
/** Pathname de cada entrada de `stack` (A.18.127: detectar loop de voltar). */
const paths: (string | null)[] = [];
const listeners = new Set<() => void>();
const MAX_STACK = 60;
const NAV_STACK_STATE = '__fgNavStack';
const NAV_PATHS_STATE = '__fgNavPaths';

function notify() {
  for (const listener of listeners) listener();
}

type HistoryStateWithUsr = { usr?: Record<string, unknown> } | null;

/**
 * Retrato da pilha embutido em `history.state.usr` de cada entrada —
 * sobrevive a reload e acompanha back/forward: ao chegar numa entrada que
 * já tem retrato, restaura a pilha daquele ponto (em vez de tratar um POP
 * desconhecido pós-reload como predecessor interno, o que poderia fazer o
 * Voltar navegar para fora do app).
 */
function persistedSnapshot(): string[] | null {
  try {
    const snap = (history.state as HistoryStateWithUsr)?.usr?.[NAV_STACK_STATE];
    return Array.isArray(snap) ? snap.filter((k): k is string => typeof k === 'string') : null;
  } catch {
    return null;
  }
}

function persistedPathsSnapshot(): (string | null)[] | null {
  try {
    const snap = (history.state as Record<string, unknown> | null)?.usr as
      | Record<string, unknown>
      | undefined;
    const val = snap?.[NAV_PATHS_STATE];
    return Array.isArray(val)
      ? val.map((p) => (typeof p === 'string' ? p : null))
      : null;
  } catch {
    return null;
  }
}

function persist() {
  try {
    const state = history.state as (Record<string, unknown> & { usr?: Record<string, unknown> }) | null;
    history.replaceState(
      {
        ...(state ?? {}),
        usr: {
          ...(state?.usr ?? {}),
          [NAV_STACK_STATE]: stack.slice(-MAX_STACK),
          [NAV_PATHS_STATE]: paths.slice(-MAX_STACK),
        },
      },
      ''
    );
  } catch {
    // history indisponível (jsdom/SSR) — pilha continua só em memória
  }
}

export function subscribeNavHistory(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function recordLocation(action: NavigationType, key: string, pathname?: string) {
  // pathname é opcional para chamadas antigas; sem ele a entrada fica sem
  // path (null) e não participa da detecção de loop de voltar.
  const path = pathname ?? null;
  // Idempotente: vários hooks/componentes podem registrar a mesma key.
  if (stack[stack.length - 1] === key) {
    if (path) paths[paths.length - 1] = path;
    persist();
    return;
  }
  const snap = persistedSnapshot();
  // O retrato só manda quando a pilha em memória está vazia (módulo
  // recarregado = reload da página). Com pilha viva, o fluxo normal de
  // PUSH/REPLACE/POP decide — restaurar aqui descartaria entradas reais
  // (em jsdom o history.state é global e o retrato vaza entre testes).
  if (snap && snap.length > 0 && stack.length === 0) {
    const anteriores = snap.slice(0, -1).filter((k) => k !== key);
    stack.push(...anteriores, key);
    const snapPaths = persistedPathsSnapshot();
    // O retrato de paths só vale se tiver o mesmo tamanho do de keys.
    const prefixoPaths =
      snapPaths && snapPaths.length === snap.length
        ? snapPaths.slice(0, -1).slice(-anteriores.length)
        : anteriores.map(() => null);
    while (prefixoPaths.length < anteriores.length) prefixoPaths.unshift(null);
    paths.push(...prefixoPaths, path);
  } else if (action === 'POP') {
    const idx = stack.lastIndexOf(key);
    if (idx >= 0) {
      // Voltou a uma entrada conhecida — descarta o que veio depois.
      stack.length = idx + 1;
      paths.length = idx + 1;
      if (path) paths[idx] = path;
    } else {
      // POP para entrada sem retrato nem registro — pode ser uma entrada
      // EXTERNA na mesma aba. Tratá-la como interna deixaria o Voltar
      // seguir para fora do app; rebatendo a pilha o Voltar cai no
      // fallback em vez de navegar para fora.
      stack.length = 0;
      paths.length = 0;
      stack.push(key);
      paths.push(path);
    }
  } else if (action === 'REPLACE') {
    if (stack.length === 0) {
      stack.push(key);
      paths.push(path);
    } else {
      stack[stack.length - 1] = key;
      paths[paths.length - 1] = path;
    }
  } else {
    // PUSH
    stack.push(key);
    paths.push(path);
  }
  persist();
  notify();
}

export interface CorteDeLoopDeVoltar {
  /** true quando o topo da pilha é uma oscilação P→Q→P e foi aparado. */
  cortado: boolean;
  /**
   * Para onde ir depois do corte: o pathname da entrada anterior à
   * oscilação, ou null quando o ciclo começa na primeira entrada (aí o
   * chamador usa o fallback da rota).
   */
  destino: string | null;
}

/**
 * A.18.127 — Voltar em oscilação (P→Q→P): a pilha imediata alterna entre
 * dois pathnames, então `navigate(-1)` só troca P por Q e Q por P para
 * sempre (ex.: Aba → menu → Aba, ou uma rota que redireciona de volta).
 * Detecta o ciclo no fim da pilha, apara as entradas que oscilam e devolve
 * o destino anterior ao ciclo (ou null → fallback). Sem ciclo, não mexe.
 */
export function cortarLoopDeVoltar(): CorteDeLoopDeVoltar {
  const n = stack.length;
  const atual = paths[n - 1] ?? null;
  const anterior = paths[n - 2] ?? null;
  if (n < 3 || !atual || !anterior || atual === anterior || paths[n - 3] !== atual) {
    return { cortado: false, destino: null };
  }
  // Anda para trás enquanto a sequência alterna entre `atual` e `anterior`.
  let esperado: string = atual;
  let i = n - 1;
  let inicioDoCiclo = n - 3;
  while (i >= 0 && paths[i] === esperado) {
    inicioDoCiclo = i;
    esperado = esperado === atual ? anterior : atual;
    i -= 1;
  }
  const destino = inicioDoCiclo > 0 ? (paths[inicioDoCiclo - 1] ?? null) : null;
  stack.length = inicioDoCiclo;
  paths.length = inicioDoCiclo;
  // Sem persistir aqui, o retrato antigo em history.state seria restaurado
  // pelo próximo recordLocation (pilha vazia + retrato = "reload") e
  // ressuscitaria exatamente as entradas que acabamos de aparar.
  persist();
  notify();
  return { cortado: true, destino };
}

/** Quantas entradas internas existem abaixo da atual (0 = deep-link/fallback). */
export function internalDepth(): number {
  return Math.max(0, stack.length - 1);
}

/**
 * Direção de um POP para `key`: 'back' se a entrada existe abaixo do topo,
 * 'forward' quando o usuário avançou para uma entrada que já tinha sido
 * descartada da pilha (Forward do browser também chega como POP).
 */
export function popDirectionFor(key: string): 'back' | 'forward' {
  const idx = stack.lastIndexOf(key);
  return idx >= 0 && idx < stack.length - 1 ? 'back' : 'forward';
}

/** Limpa a pilha — usado em testes para isolar casos. */
export function resetNavHistory(): void {
  stack.length = 0;
  paths.length = 0;
  persist();
  notify();
}
