import { toast } from 'sonner';

// ============================================
// Error Handling Utilities
// ============================================

export type ErrorSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface AppError {
  message: string;
  code?: string;
  severity: ErrorSeverity;
  originalError?: unknown;
  context?: Record<string, unknown>;
  timestamp: Date;
  retryable: boolean;
}


/**
 * Error codes for categorization
 */
export const ErrorCodes = {
  // Network errors
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT: 'TIMEOUT',
  RATE_LIMITED: 'RATE_LIMITED',

  // Auth errors
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  SESSION_EXPIRED: 'SESSION_EXPIRED',

  // Data errors
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  CONFLICT: 'CONFLICT',

  // Server errors
  SERVER_ERROR: 'SERVER_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',

  // Client errors
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
} as const;

export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes];

/**
 * User-friendly error messages in Portuguese
 */
const ErrorMessages: Record<ErrorCode, string> = {
  [ErrorCodes.NETWORK_ERROR]: 'Erro de conexão. Verifique sua internet e tente novamente.',
  [ErrorCodes.TIMEOUT]: 'A requisição demorou muito. Tente novamente.',
  [ErrorCodes.RATE_LIMITED]: 'Muitas requisições. Aguarde um momento e tente novamente.',
  [ErrorCodes.UNAUTHORIZED]: 'Sessão expirada. Faça login novamente.',
  [ErrorCodes.FORBIDDEN]: 'Você não tem permissão para esta ação.',
  [ErrorCodes.SESSION_EXPIRED]: 'Sua sessão expirou. Faça login novamente.',
  [ErrorCodes.NOT_FOUND]: 'Recurso não encontrado.',
  [ErrorCodes.VALIDATION_ERROR]: 'Dados inválidos. Verifique as informações.',
  [ErrorCodes.CONFLICT]: 'Conflito de dados. Atualize a página e tente novamente.',
  [ErrorCodes.SERVER_ERROR]: 'Erro no servidor. Tente novamente em alguns minutos.',
  [ErrorCodes.SERVICE_UNAVAILABLE]: 'Serviço temporariamente indisponível.',
  [ErrorCodes.UNKNOWN_ERROR]: 'Ocorreu um erro inesperado. Tente novamente.',
};

/**
 * A.18b.40: causas que o banco/PostgREST devolvem em `error.code`. Sem isso o
 * usuario via sempre "erro inesperado" e o suporte nao sabia se era
 * permissao, dado duplicado ou campo obrigatorio.
 */
const PostgresCodeMessages: Record<string, string> = {
  '23505': 'Ja existe um registro com esses dados. Confira duplicidade antes de salvar.',
  '23503': 'Este registro esta ligado a outro e nao pode ser alterado ou excluido assim.',
  '23502': 'Faltou preencher um campo obrigatorio.',
  '23514': 'Um dos valores nao passou na regra de negocio do banco.',
  '42501': 'Seu perfil nao tem permissao para esta acao.',
  '42P01': 'A tabela consultada nao existe neste ambiente (versao do sistema desatualizada).',
  '57014': 'A consulta demorou demais e foi cancelada. Tente novamente.',
  '22001': 'Um dos textos passou do limite de tamanho do campo.',
  '22P02': 'Um dos campos esta em formato invalido.',
  'PGRST116': 'Registro nao encontrado.',
  'PGRST301': 'Sua sessao expirou. Faca login novamente.',
};
const PostgresCodeToErrorCode: Record<string, ErrorCode> = {
  '23505': ErrorCodes.CONFLICT,
  '23503': ErrorCodes.CONFLICT,
  '23502': ErrorCodes.VALIDATION_ERROR,
  '23514': ErrorCodes.VALIDATION_ERROR,
  '42501': ErrorCodes.FORBIDDEN,
  '42P01': ErrorCodes.SERVER_ERROR,
  '57014': ErrorCodes.TIMEOUT,
  '22001': ErrorCodes.VALIDATION_ERROR,
  '22P02': ErrorCodes.VALIDATION_ERROR,
  'PGRST116': ErrorCodes.NOT_FOUND,
  'PGRST301': ErrorCodes.SESSION_EXPIRED,
};

function obterCodigoPostgres(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' && code.trim().length > 0) return code.trim().toUpperCase();
  return null;
}

/**
 * Parses an error and returns a categorized ErrorCode
 */
export function categorizeError(error: unknown): ErrorCode {
  if (!error) return ErrorCodes.UNKNOWN_ERROR;

  const codigoPostgres = obterCodigoPostgres(error);
  if (codigoPostgres && PostgresCodeToErrorCode[codigoPostgres]) {
    return PostgresCodeToErrorCode[codigoPostgres];
  }

  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  // Network errors
  if (message.includes('network') || message.includes('fetch') || message.includes('failed to fetch')) {
    return ErrorCodes.NETWORK_ERROR;
  }

  // Timeout
  if (message.includes('timeout') || message.includes('408')) {
    return ErrorCodes.TIMEOUT;
  }

  // Rate limiting
  if (message.includes('rate limit') || message.includes('429') || message.includes('too many')) {
    return ErrorCodes.RATE_LIMITED;
  }

  // Auth errors
  if (message.includes('401') || message.includes('unauthorized') || message.includes('not authenticated')) {
    return ErrorCodes.UNAUTHORIZED;
  }

  if (message.includes('403') || message.includes('forbidden') || message.includes('access denied')) {
    return ErrorCodes.FORBIDDEN;
  }

  if (message.includes('jwt') || message.includes('token expired') || message.includes('session')) {
    return ErrorCodes.SESSION_EXPIRED;
  }

  // Data errors
  if (message.includes('404') || message.includes('not found')) {
    return ErrorCodes.NOT_FOUND;
  }

  if (message.includes('400') || message.includes('422') || message.includes('validation') || message.includes('invalid')) {
    return ErrorCodes.VALIDATION_ERROR;
  }

  if (message.includes('409') || message.includes('conflict') || message.includes('duplicate')) {
    return ErrorCodes.CONFLICT;
  }

  // Server errors
  if (message.includes('500') || message.includes('internal server')) {
    return ErrorCodes.SERVER_ERROR;
  }

  if (message.includes('502') || message.includes('503') || message.includes('504') || message.includes('unavailable')) {
    return ErrorCodes.SERVICE_UNAVAILABLE;
  }

  return ErrorCodes.UNKNOWN_ERROR;
}

/**
 * Códigos que o Postgres devolve quando um gatilho recusa a operação com
 * `RAISE EXCEPTION`: a mensagem já vem pronta em PT-BR e com os números do
 * caso (item, quantidade pedida, saldo disponível), então traduzir ou trocar
 * por um rótulo genérico só apaga a informação.
 */
const CodigosDeRegraDoBanco = new Set(['P0001', '22023']);

function extrairMensagem(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message;
    // O erro do PostgREST é objeto simples: `String(error)` daria
    // "[object Object]".
    if (typeof message === 'string') return message;
  }
  return '';
}

/**
 * Motivo que o próprio banco já escreveu para o operador ao recusar a operação
 * por regra de negócio. Devolve null em qualquer outro caso — inclusive erro
 * técnico (rede, sessão, código de Postgres com tradução própria) —, para o
 * chamador manter o rótulo genérico da tela.
 */
export function motivoDeRegraDoBanco(error: unknown): string | null {
  const mensagem = extrairMensagem(error).trim();
  if (!mensagem) return null;

  const codigoPostgres = obterCodigoPostgres(error);
  if (codigoPostgres) {
    return CodigosDeRegraDoBanco.has(codigoPostgres) ? mensagem : null;
  }

  // Sem código do Postgres não há como saber se o texto foi escrito para o
  // operador: `new TypeError('Load failed')` (falha de fetch no Safari/iOS) não
  // casa nenhuma palavra-chave de `categorizeError` e vazaria em inglês para a
  // tela. Mensagem técnica não vira toast; fica o rótulo genérico.
  return null;
}

/**
 * Creates a standardized AppError from any error
 */

/**
 * Traduz o erro do banco/servidor para a mensagem em portugues mantendo o
 * objeto original (code, originalError, contexto) para quem captura acima —
 * o toast da mutation usa o code original, nao a mensagem traduzida.
 */
export function traduzirErroParaUsuario(error: unknown, context?: Record<string, unknown>): Error {
  // Mensagem de regra de negocio ja nasce pronta para o usuario: traduzir
  // trocaria "Nenhuma maquina foi removida" por "erro inesperado".
  const erro = error instanceof Error ? error : new Error(String(error));
  if (categorizeError(error) === ErrorCodes.UNKNOWN_ERROR) return erro;
  const traduzido = createAppError(error, context);
  const causa = error as { code?: unknown; details?: unknown; hint?: unknown } | null;
  return Object.assign(new Error(traduzido.message), {
    code: causa?.code,
    details: causa?.details,
    hint: causa?.hint,
    severity: traduzido.severity,
    retryable: traduzido.retryable,
    originalError: error,
    context,
  });
}
export function createAppError(
  error: unknown,
  context?: Record<string, unknown>
): AppError {

  const code = categorizeError(error);
  const codigoPostgres = obterCodigoPostgres(error);
  const message =
    (codigoPostgres ? PostgresCodeMessages[codigoPostgres] : undefined) ?? ErrorMessages[code];

  const severity: ErrorSeverity =
    code === ErrorCodes.UNAUTHORIZED || code === ErrorCodes.SESSION_EXPIRED ? 'warning' :
    code === ErrorCodes.SERVER_ERROR || code === ErrorCodes.SERVICE_UNAVAILABLE ? 'critical' :
    code === ErrorCodes.RATE_LIMITED ? 'info' :
    'error';

  const retryableCodes: ErrorCode[] = [
    ErrorCodes.NETWORK_ERROR,
    ErrorCodes.TIMEOUT,
    ErrorCodes.RATE_LIMITED,
    ErrorCodes.SERVER_ERROR,
    ErrorCodes.SERVICE_UNAVAILABLE,
  ];

  const retryable = retryableCodes.includes(code);

  return {
    message,
    code,
    severity,
    originalError: error,
    context,
    timestamp: new Date(),
    retryable,
  };
}

/**
 * Shows an error toast with appropriate styling
 */
export function showErrorToast(
  error: unknown,
  customMessage?: string,
  context?: Record<string, unknown>
): void {

  const appError = createAppError(error, context);
  const message = customMessage || appError.message;

  switch (appError.severity) {
    case 'critical':
      toast.error(message, {
        description: 'Se o problema persistir, contate o suporte.',
        duration: 8000,
      });
      break;
    case 'warning':
      toast.warning(message, {
        duration: 5000,
      });
      break;
    case 'info':
      toast.info(message, {
        duration: 4000,
      });
      break;
    default:
      toast.error(message, {
        duration: 5000,
      });
  }

  // Log to console/monitor
  import('./logger').then(({ logger }) => {
    logger.error(`AppError [${appError.code}]: ${message}`, { 
      originalError: appError.originalError, 
      context,
      severity: appError.severity,
      timestamp: appError.timestamp
    });
  }).catch(() => {
    // Fallback if logger fails: emit a single line to stderr via a safe channel.
    // We intentionally do not re-enter the logger to avoid recursion.
    if (typeof globalThis !== 'undefined' && typeof (globalThis as { reportError?: (e: unknown) => void }).reportError === 'function') {
      (globalThis as { reportError: (e: unknown) => void }).reportError(new Error(`AppError [${appError.code}]: ${message}`));
    }
  });
}

/**
 * Shows a success toast
 */
export function showSuccessToast(message: string, description?: string): void {
  toast.success(message, {
    description,
    duration: 3000,
  });
}

/**
 * Wraps an async function with error handling
 */
export async function withErrorHandling<T>(
  fn: () => Promise<T>,
  options?: {
    showToast?: boolean;
    customMessage?: string;
    context?: Record<string, unknown>;
    onError?: (error: AppError) => void;
  }
): Promise<T | null> {
  const { showToast = true, customMessage, context, onError } = options || {};

  try {
    return await fn();
  } catch (error) {
    const appError = createAppError(error, context);

    if (showToast) {
      showErrorToast(error, customMessage, context);
    }

    if (onError) {
      onError(appError);
    }

    return null;
  }
}

/**
 * Creates a mutation error handler for React Query
 */
export function createMutationErrorHandler(
  customMessage?: string,
  context?: Record<string, unknown>
) {
  return (error: unknown) => {
    showErrorToast(error, customMessage, context);
  };
}

/**
 * Checks if an error is a specific type
 */
export function isErrorCode(error: unknown, code: ErrorCode): boolean {
  return categorizeError(error) === code;
}

/**
 * Checks if the error is network-related
 */
export function isNetworkError(error: unknown): boolean {
  const code = categorizeError(error);
  return code === ErrorCodes.NETWORK_ERROR || code === ErrorCodes.TIMEOUT;
}

/**
 * Checks if the error is auth-related
 */
export function isAuthError(error: unknown): boolean {
  const code = categorizeError(error);
  return code === ErrorCodes.UNAUTHORIZED ||
         code === ErrorCodes.FORBIDDEN ||
         code === ErrorCodes.SESSION_EXPIRED;
}

