import { QueryCache, QueryClient } from '@tanstack/react-query';
import { categorizeError, createMutationErrorHandler } from './errorHandling';

// ============================================
// Query Configuration with Retry Mechanisms
// ============================================

// Stale time configuration
export const STALE_TIMES = {
  STATIC: 15 * 60 * 1000,    // 15 minutes for static data (techniques, machines)
  DYNAMIC: 45 * 1000,        // 45 seconds for dynamic data (jobs)
  REALTIME: 10 * 1000,       // 10 seconds for realtime data
  USER: 5 * 60 * 1000,       // 5 minutes for user data
} as const;

// Shared Query Keys to avoid duplication
export const QUERY_KEYS = {
  JOBS: ['jobs'],
  // FAST[17]: historico da primeira peca de cada OS e a fila de aprovacao.
  FIRST_PIECE: ['first-piece-approvals'],
  // Distinct from JOBS: jobsService.getAll({ recentOnly: true }) returns a
  // different result set (unfinished + last 30 days only) than the plain
  // JOBS key's full history. They must never share a cache entry — whichever
  // hook resolved/invalidated last would silently overwrite the other's data
  // for every consumer of that key (see useJobs vs useSchedulingData).
  JOBS_RECENT: ['jobs', 'recent'],
  // Duas leituras diferentes dividiam esta chave: machinesService.getAll() (todas
  // as maquinas, tela de agendamento) e machinesService.getActive() (so ativas).
  // O react-query identifica a consulta so pela chave, entao qual funcao rodava
  // dependia de quem abriu a tela primeiro. Por isso existem duas chaves.
  MACHINES: ['machines', 'active'],
  MACHINES_ALL: ['machines', 'all'],
  // A.2.3: invalidar so `MACHINES` ('active') NAO atinge 'all' — a tela de
  // agendamento (MACHINES_ALL) ficava com a lista velha quando o realtime
  // avisava de maquina nova/alterada. Invalide pelo prefixo comum.
  MACHINES_ROOT: ['machines'],
  TECHNIQUES: ['techniques'],
  PROFILES: ['profiles'],
  OPERATOR_PROFILES: ['operator-profiles'],
  PAGINATED_JOBS: ['paginated-jobs'],
  OPERATORS: ['operators'],
  SCHEDULING_DATA: ['scheduling-data'],
  USERS_MANAGEMENT: ['users-management'],
  USER_ROLES_MANAGEMENT: ['user-roles-management'],
  TECHNIQUES_ADMIN: ['techniques-admin'],
  AUDIT_TRAIL: ['audit-trail'],
  LOGIN_AUDIT: ['login-audit'],
  SECURITY_ALERTS: ['security-alerts'],
} as const;

// Retry configuration
export const RETRY_CONFIG = {
  maxRetries: 3,
  baseDelay: 1000,  // 1 second
  maxDelay: 30000,  // 30 seconds
} as const;

/**
 * Exponential backoff retry delay calculator
 * @param attemptIndex - The current retry attempt (0-based)
 * @returns Delay in milliseconds before next retry
 */
export function calculateRetryDelay(attemptIndex: number): number {
  const delay = Math.min(
    RETRY_CONFIG.baseDelay * Math.pow(2, attemptIndex),
    RETRY_CONFIG.maxDelay
  );
  // Add jitter (±25%) to prevent thundering herd
  const jitter = delay * 0.25 * (Math.random() * 2 - 1);
  return Math.round(delay + jitter);
}

// PostgREST error codes that must not be retried (auth/permission/client errors).
// PGRST301 = JWT expired, PGRST302 = JWT invalid claim, PGRST303 = role claim missing,
// PGRST304 = JWT secret empty, 42501 = RLS/privilege denied, 28000 = invalid auth spec.
const NO_RETRY_POSTGREST_CODES = new Set([
  'PGRST301', 'PGRST302', 'PGRST303', 'PGRST304',
  '42501', '28000', '28P01',
]);

/**
 * Determines if an error should trigger a retry
 * @param error - The error to check
 * @returns true if the error is retryable
 */
function isAppErrorLike(error: unknown): error is { retryable: boolean } {
  return (
    typeof error === 'object' && error !== null &&
    typeof (error as { retryable?: unknown }).retryable === 'boolean'
  );
}

export function shouldRetry(error: unknown): boolean {
  // AppError already classified the failure once (retryable true only for network,
  // timeout, rate limit, 5xx). Trust it instead of re-deriving from the message.
  if (isAppErrorLike(error) && !error.retryable) {
    return false;
  }

  // Don't retry on 4xx errors (client errors) except 408 (timeout) and 429 (rate limit)
  if (error instanceof Error) {
    // PostgrestError (extends Error) carries a `code` property with a PostgreSQL/PostgREST
    // error code. Check it before falling through to message-based detection so that
    // RLS violations and JWT errors are never retried (they would always fail identically).
    const code = (error as Error & { code?: string }).code;
    if (code && NO_RETRY_POSTGREST_CODES.has(code)) {
      return false;
    }

    const message = error.message.toLowerCase();

    // Network errors - always retry
    if (message.includes('network') || message.includes('fetch')) {
      return true;
    }

    // Timeout errors - retry
    if (message.includes('timeout') || message.includes('408')) {
      return true;
    }

    // Rate limit - retry with backoff
    if (message.includes('rate limit') || message.includes('429') || message.includes('too many')) {
      return true;
    }

    // Server errors (5xx) - retry
    if (message.includes('500') || message.includes('502') || message.includes('503') || message.includes('504')) {
      return true;
    }

    // Auth/permission errors - don't retry
    if (
      message.includes('401') || message.includes('403') ||
      message.includes('unauthorized') || message.includes('forbidden') ||
      message.includes('permission denied') || message.includes('jwt')
    ) {
      return false;
    }

    // Not found - don't retry
    if (message.includes('404') || message.includes('not found')) {
      return false;
    }

    // Validation errors - don't retry
    if (message.includes('400') || message.includes('422') || message.includes('validation')) {
      return false;
    }
  }

  // Default: retry up to max retries
  return true;
}

// ============================================
// Preferência "Atualização Automática" (SettingsPage)
// ============================================

/**
 * Intervalo padrão da atualização automática. NÃO é aplicado no QueryClient:
 * um `refetchInterval` no default punha TODA consulta do app em poll de 60s
 * (incluindo cadastro, relatório e tela de consulta). Cada consulta que precisa
 * de atualização automática declara a sua com
 * `refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS)`; as telas de
 * admin já tinham cadência própria (ex.: `useMonitoringData` 30s).
 */
export const AUTO_REFRESH_INTERVAL_MS = 60 * 1000;

function currentUserId(): string | null {
  // O client Supabase persiste a sessão em sessionStorage
  // (src/integrations/supabase/client.ts) — checa ele PRIMEIRO: um
  // auth-token velho no localStorage (setup anterior) não pode
  // sequestrar o userId da sessão ativa.
  for (const storage of [sessionStorage, localStorage]) {
    try {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key && /^sb-.*-auth-token$/.test(key)) {
          const session = JSON.parse(storage.getItem(key) ?? '{}');
          const id = session?.user?.id ?? session?.currentSession?.user?.id;
          if (id) return id;
        }
      }
    } catch {
      // storage indisponível — tenta o próximo
    }
  }
  return null;
}

/**
 * A preferência 'Atualização Automática' era gravada e nunca lida: desligá-la
 * não mudava nada (UI-22). Lê `autoRefresh` em `app-settings-<uid>` — a mesma
 * chave por usuário que `SettingsPage` grava, com o mesmo fallback 'guest'.
 * Ligado quando ausente: é o default de `usePersistedSettings`.
 */
export function isAutoRefreshEnabled(): boolean {
  try {
    const key = `app-settings-${currentUserId() ?? 'guest'}`;
    const settings = JSON.parse(localStorage.getItem(key) ?? '{}');
    return settings.autoRefresh !== false;
  } catch {
    // storage indisponível — mantém a atualização ligada
    return true;
  }
}

/**
 * A.17.2: intervalo de atualizacao que respeita o switch 'Atualizacao
 * Automatica'. Hooks que querem cadencia propria passavam um numero fixo e
 * continuavam consultando com o switch desligado — o texto da tela prometia
 * algo que 12 consultas ignoravam. Use sempre este helper no lugar do numero.
 */
export function intervaloAuto(ms: number): number | false {
  return isAutoRefreshEnabled() ? ms : false;
}

/**
 * Default query options with retry configuration
 */
export const defaultQueryOptions = {
  retry: (failureCount: number, error: unknown) => {
    if (failureCount >= RETRY_CONFIG.maxRetries) return false;
    return shouldRetry(error);
  },
  retryDelay: calculateRetryDelay,
  // Função, não valor: o QueryClient é único e criado no boot
  // (src/providers/AppProviders.tsx:46), então ler a preferência uma vez
  // congelaria o valor até o reload da página.
  refetchOnWindowFocus: () => isAutoRefreshEnabled(),
  refetchOnReconnect: true,
} as const;

/**
 * Falha de leitura não avisava o usuário: a tela simplesmente ficava vazia e
 * o operador concluía que não havia trabalho. O tratador global cobre todas as
 * consultas de uma vez, no mesmo formato de mensagem já usado nas mutações.
 *
 * Sessão expirada ou rede fora derrubam dezenas de consultas juntas; sem a
 * janela de deduplicação abaixo o usuário receberia uma avalanche de avisos.
 */
const QUERY_ERROR_DEDUP_WINDOW_MS = 15_000;
const ultimoAvisoPorCodigo = new Map<string, number>();

/** Usado pelos testes para isolar um caso do outro. */
export function limparJanelaDeduplicacao(): void {
  ultimoAvisoPorCodigo.clear();
}

export function reportQueryError(error: unknown): void {
  const agora = Date.now();
  const codigo = String(categorizeError(error));
  const anterior = ultimoAvisoPorCodigo.get(codigo);
  if (anterior !== undefined && agora - anterior < QUERY_ERROR_DEDUP_WINDOW_MS) return;
  ultimoAvisoPorCodigo.set(codigo, agora);
  createMutationErrorHandler(undefined, { source: 'query' })(error);
}

/**
 * Creates a configured QueryClient with global defaults
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError: reportQueryError }),
    defaultOptions: {
      queries: {
        ...defaultQueryOptions,
        staleTime: STALE_TIMES.DYNAMIC,
        gcTime: 10 * 60 * 1000, // 10 minutes garbage collection
      },
      mutations: {
        retry: 1, // Mutations retry once by default
        retryDelay: RETRY_CONFIG.baseDelay,
      },
    },
  });
}

// ============================================
// Pagination Utilities
// ============================================

export interface PaginationParams {
  page: number;
  pageSize: number;
}

export interface PaginatedResult<T> {
  data: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

/**
 * Calculates pagination range for Supabase queries
 * @param page - Current page (1-indexed)
 * @param pageSize - Items per page
 * @returns Object with from and to values for .range()
 */
export function calculateRange(page: number, pageSize: number): { from: number; to: number } {
  const validPage = Math.max(1, page);
  const validPageSize = Math.min(Math.max(1, pageSize), MAX_PAGE_SIZE);

  const from = (validPage - 1) * validPageSize;
  const to = from + validPageSize - 1;

  return { from, to };
}

/**
 * Creates a paginated result object from query data
 */
export function createPaginatedResult<T>(
  data: T[],
  totalCount: number,
  page: number,
  pageSize: number
): PaginatedResult<T> {
  const totalPages = Math.ceil(totalCount / pageSize);

  return {
    data,
    totalCount,
    page,
    pageSize,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}
