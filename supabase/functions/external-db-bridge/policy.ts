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
  return {
    valid: true,
    data: {
      action: body.action,
      table: body.table,
      rpc: body.rpc,
      params: body.params || {},
    },
  };
}
