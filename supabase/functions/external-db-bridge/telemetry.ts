/**
 * Logica pura do tunel de banco, isolada do handler para poder ser importada
 * por teste (etapa 209).
 *
 * `index.ts` chama `Deno.serve` no topo do modulo, logo nao e importavel fora
 * do Deno — e por isso que `index.test.ts` tinha 628 linhas validando uma
 * COPIA destas funcoes escrita dentro do proprio teste ("Re-implement the pure
 * logic functions here to test them in isolation"). Copia nao protege nada: o
 * teste mais longo do repositorio passava verde enquanto o codigo que roda
 * podia divergir. Mesma solucao que a etapa 254 usou para a politica
 * (`policy.ts`).
 */

export interface TelemetryPayload {
  operation: string;
  table_name?: string | null;
  rpc_name?: string | null;
  duration_ms: number;
  record_count?: number | null;
  query_limit?: number | null;
  query_offset?: number | null;
  count_mode?: string | null;
  severity: string;
  error_message?: string | null;
  user_id?: string | null;
}

/** Classifica a duracao da consulta em faixas de severidade. */
export function classifySeverity(durationMs: number, hasError: boolean): string {
  if (hasError) return "error";
  if (durationMs >= 8000) return "very_slow";
  if (durationMs >= 3000) return "slow";
  return "normal";
}

/** Monta o registro de telemetria a partir dos dados da requisicao. */
export function buildTelemetryPayload(
  operation: string,
  tableName: string | null,
  rpcName: string | null,
  durationMs: number,
  opts: {
    recordCount?: number | null;
    queryLimit?: number | null;
    queryOffset?: number | null;
    countMode?: string | null;
    errorMessage?: string | null;
    userId?: string | null;
  } = {},
): TelemetryPayload {
  const hasError = !!opts.errorMessage;
  return {
    operation,
    table_name: tableName,
    rpc_name: rpcName,
    duration_ms: Math.max(0, Math.round(durationMs)),
    record_count: opts.recordCount ?? null,
    query_limit: opts.queryLimit ?? null,
    query_offset: opts.queryOffset ?? null,
    count_mode: opts.countMode ?? null,
    severity: classifySeverity(durationMs, hasError),
    error_message: opts.errorMessage ?? null,
    user_id: opts.userId ?? null,
  };
}

/**
 * Valida a lista de colunas para impedir travessia por chave estrangeira.
 * Só identificadores simples separados por virgula: sem espaco, sem select
 * aninhado, sem expansao de relacao (ex.: "*, outra_tabela(*)").
 */
const COLUMNS_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*(,[a-zA-Z_][a-zA-Z0-9_]*)*$/;

export function validateColumns(columns: unknown): string | null {
  if (!columns || columns === "*") return "*";
  if (typeof columns !== "string") return null;
  const trimmed = columns.trim();
  if (!COLUMNS_PATTERN.test(trimmed)) return null;
  return trimmed;
}
