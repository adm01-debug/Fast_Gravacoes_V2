/**
 * Politica de autorizacao do bridge, isolada do handler para poder ser
 * importada por teste: `index.ts` chama `Deno.serve` no topo do modulo, logo
 * nao e importavel fora do Deno — foi por isso que o teste do bridge validava
 * uma copia da logica em vez do codigo que roda.
 */

/**
 * Defense-in-depth allowlist. Even admins must not use this bridge to
 * hit auth/storage internals or arbitrary security-definer functions.
 * Extend cautiously — every entry bypasses RLS.
 */
/**
 * Tabelas que definem quem e quem (user_roles), o que aconteceu (audit_log) e
 * os eventos de seguranca ficam fora da allowlist: o bridge roda com
 * service-role, sem RLS, e era por aqui que um manager podia se promover a
 * admin e adulterar a trilha (SEG-04).
 */
export const ALLOWED_TABLES = new Set<string>([
  "jobs",
  "machines",
  "operators",
  "profiles",
  "inventory_items",
  "inventory_movements",
  "technical_sheets",
  "maintenance_records",
  "maintenance_schedules",
  "push_subscriptions",
  "query_telemetry",
  "webhook_logs",
  "bitrix24_sync_history",
]);

/** Acoes que alteram dados; no bridge exigem o papel admin. */
export const WRITE_ACTIONS = new Set<string>(["insert", "update", "upsert", "delete"]);

export const ALLOWED_RPCS = new Set<string>([
  "get_user_role",
  "has_role",
  "has_any_active_role",
  "verify_audit_chain",
  "increment_sheet_view_count",
  "check_and_notify_kpi_alert",
  "refresh_operator_rankings",
]);

/**
 * Escrita por este caminho (service-role, sem RLS) fica so com admin: manager
 * mantem a leitura que ja usava.
 */
export function isWriteAllowedForRoles(action: string, roles: readonly string[]): boolean {
  if (!WRITE_ACTIONS.has(action)) return true;
  return roles.includes("admin");
}

/**
 * A.13.77: o bridge roda com service-role, entao `limit`/`offset`/`data` vindos
 * do chamador nao podem passar direto para o PostgREST — sem teto, um select
 * com `limit=1000000` derruba a function por memoria e um insert com 50 mil
 * linhas segura a conexao. Valores fora da faixa sao normalizados aqui (nao
 * recusados) porque o chamador e o ERP, que nao deve quebrar por pedir demais.
 */
export const BRIDGE_MAX_LIMIT = 1000;
export const BRIDGE_DEFAULT_LIMIT = 100;
export const BRIDGE_MAX_ROWS = 500;

function clampInt(valor: unknown, minimo: number, maximo: number, padrao: number): number {
  const n = typeof valor === "number" ? valor : typeof valor === "string" ? Number(valor) : NaN;
  if (!Number.isFinite(n)) return padrao;
  return Math.min(maximo, Math.max(minimo, Math.floor(n)));
}

/** Normaliza os params de tabela (nunca os de RPC, que sao do contrato da funcao). */
export function normalizarParamsDeTabela(params: Record<string, unknown>): Record<string, unknown> {
  const saida: Record<string, unknown> = { ...params };
  if (saida.limit !== undefined || saida.offset !== undefined) {
    saida.limit = clampInt(saida.limit, 1, BRIDGE_MAX_LIMIT, BRIDGE_DEFAULT_LIMIT);
    saida.offset = clampInt(saida.offset, 0, Number.MAX_SAFE_INTEGER, 0);
  }
  return saida;
}

/** Validate incoming bridge request */
export function validateBridgeRequest(body: any): {
  valid: boolean;
  error?: string;
  data?: {
    action: string;
    table?: string;
    rpc?: string;
    params?: Record<string, unknown>;
  };
} {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Request body must be a JSON object" };
  }
  if (!body.action || typeof body.action !== "string") {
    return { valid: false, error: "Missing or invalid 'action' field" };
  }
  const validActions = ["select", "insert", "update", "delete", "rpc", "upsert"];
  if (!validActions.includes(body.action)) {
    return { valid: false, error: `Ação inválida. Permitidas: ${validActions.join(", ")}` };
  }
  if (body.action === "rpc") {
    if (!body.rpc || typeof body.rpc !== "string") {
      return { valid: false, error: "RPC action requires a 'rpc' field" };
    }
    if (!ALLOWED_RPCS.has(body.rpc)) {
      return { valid: false, error: "RPC não permitida" };
    }
  } else {
    if (!body.table || typeof body.table !== "string") {
      return { valid: false, error: "Non-RPC actions require a 'table' field" };
    }
    if (!ALLOWED_TABLES.has(body.table)) {
      return { valid: false, error: "Tabela não permitida" };
    }
  }
  const params: Record<string, unknown> = body.params && typeof body.params === "object" ? body.params : {};

  if (Array.isArray(params.data) && params.data.length > BRIDGE_MAX_ROWS) {
    return { valid: false, error: `'data' excede o teto de ${BRIDGE_MAX_ROWS} linhas por chamada` };
  }

  return {
    valid: true,
    data: {
      action: body.action,
      table: body.table,
      rpc: body.rpc,
      params: body.action === "rpc" ? params : normalizarParamsDeTabela(params),
    },
  };
}
