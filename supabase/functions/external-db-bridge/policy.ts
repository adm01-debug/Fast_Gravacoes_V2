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

/**
 * A.13.76: `match` e `data` iam crus para `.match()`/`.insert()`; chave com
 * pontuacao (`id.gt`, `or=(...)`, `select`) nao e nome de coluna, e sim
 * operador do PostgREST — ou seja, filtro que o chamador nao deveria montar
 * aqui. So nome simples de coluna passa, com teto de chaves por chamada.
 */
const NOME_DE_COLUNA = /^[a-z_][a-z0-9_]*$/;
export const BRIDGE_MAX_MATCH_KEYS = 20;
export const BRIDGE_MAX_DATA_KEYS = 100;

function chavesInvalidas(objeto: Record<string, unknown>, teto: number): string | null {
  const chaves = Object.keys(objeto);
  if (chaves.length > teto) return `passa de ${teto} chaves`;
  const invalida = chaves.find((k) => !NOME_DE_COLUNA.test(k));
  return invalida ? `'${invalida}' não é nome de coluna` : null;
}

/** Validate incoming bridge request */
export function validateBridgeRequest(body: any): {
  valid: boolean;
  error?: string;
  /**
   * Campo que causou a recusa, para o handler montar `error.fields` do formato
   * unico. `body` quando a recusa e do corpo inteiro.
   */
  campo?: string;
  data?: {
    action: string;
    table?: string;
    rpc?: string;
    params?: Record<string, unknown>;
  };
} {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Request body must be a JSON object", campo: "body" };
  }
  if (!body.action || typeof body.action !== "string") {
    return { valid: false, error: "Missing or invalid 'action' field", campo: "action" };
  }
  const validActions = ["select", "insert", "update", "delete", "rpc", "upsert"];
  if (!validActions.includes(body.action)) {
    return { valid: false, error: `Ação inválida. Permitidas: ${validActions.join(", ")}`, campo: "action" };
  }
  if (body.action === "rpc") {
    if (!body.rpc || typeof body.rpc !== "string") {
      return { valid: false, error: "RPC action requires a 'rpc' field", campo: "rpc" };
    }
    if (!ALLOWED_RPCS.has(body.rpc)) {
      return { valid: false, error: "RPC não permitida", campo: "rpc" };
    }
  } else {
    if (!body.table || typeof body.table !== "string") {
      return { valid: false, error: "Non-RPC actions require a 'table' field", campo: "table" };
    }
    if (!ALLOWED_TABLES.has(body.table)) {
      return { valid: false, error: "Tabela não permitida", campo: "table" };
    }
  }
  const params: Record<string, unknown> = body.params && typeof body.params === "object" ? body.params : {};

  if (Array.isArray(params.data) && params.data.length > BRIDGE_MAX_ROWS) {
    return { valid: false, error: `'data' excede o teto de ${BRIDGE_MAX_ROWS} linhas por chamada`, campo: "params.data" };
  }

  if (body.action !== "rpc") {
    if (params.match !== undefined) {
      if (!params.match || typeof params.match !== "object" || Array.isArray(params.match)) {
        return { valid: false, error: "'match' precisa ser um objeto de coluna -> valor", campo: "params.match" };
      }
      const problema = chavesInvalidas(params.match as Record<string, unknown>, BRIDGE_MAX_MATCH_KEYS);
      if (problema) return { valid: false, error: `'match' ${problema}`, campo: "params.match" };
    }

    if (params.data !== undefined) {
      const linhas = Array.isArray(params.data) ? params.data : [params.data];
      for (const linha of linhas) {
        if (!linha || typeof linha !== "object" || Array.isArray(linha)) {
          return { valid: false, error: "'data' precisa ser um objeto ou uma lista de objetos", campo: "params.data" };
        }
        const problema = chavesInvalidas(linha as Record<string, unknown>, BRIDGE_MAX_DATA_KEYS);
        if (problema) return { valid: false, error: `'data' ${problema}`, campo: "params.data" };
      }
    }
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
