/**
 * Regras puras da trilha `query_telemetry` — compartilhadas pela edge function
 * `query-telemetry` (escritora) e pelo instrumentador do navegador
 * (`src/lib/queryTelemetry.ts`). Ficar em `_shared` evita duas definicoes de
 * severidade que divergiriam com o tempo.
 */

export type SeveridadeDeConsulta = "normal" | "slow" | "very_slow" | "error";

export const LIMITE_LENTA_MS = 3000;
export const LIMITE_MUITO_LENTA_MS = 8000;
export const LIMITE_DE_DURACAO_MS = 600000;
export const TAMANHO_MAXIMO_DE_MENSAGEM = 500;

const OPERACOES = new Set(["GET", "POST", "PATCH", "PUT", "DELETE", "RPC"]);
const NOME_VALIDO = /^[a-zA-Z0-9_]{1,64}$/;

export interface ConsultaTelemetrica {
  operation: string;
  table_name: string | null;
  rpc_name: string | null;
  duration_ms: number;
  severity: SeveridadeDeConsulta;
  error_message: string | null;
}

export function classificarSeveridade(
  durationMs: number,
  errorMessage: string | null | undefined,
): SeveridadeDeConsulta {
  if (errorMessage) return "error";
  if (durationMs >= LIMITE_MUITO_LENTA_MS) return "very_slow";
  if (durationMs >= LIMITE_LENTA_MS) return "slow";
  return "normal";
}

export interface ResultadoDaValidacao {
  ok: boolean;
  erro?: string;
  /**
   * Campo que causou a recusa, para a edge function montar a lista de campos do
   * formato unico (`error.fields`). `body` quando a recusa e do corpo inteiro.
   * Este arquivo NAO pode importar zod: ele tambem entra no bundle do
   * navegador (`src/lib/queryTelemetry.ts`).
   */
  campo?: string;
  valor?: ConsultaTelemetrica;
}

/**
 * Valida o corpo enviado pelo instrumentador. A severidade nunca vem do
 * cliente: e recalculada aqui a partir da duracao e do erro.
 */
export function validarCorpoDeTelemetria(body: unknown): ResultadoDaValidacao {
  if (!body || typeof body !== "object") {
    return { ok: false, erro: "corpo invalido", campo: "body" };
  }
  const b = body as Record<string, unknown>;

  const operation = typeof b.operation === "string" ? b.operation.toUpperCase() : "";
  if (!OPERACOES.has(operation)) {
    return { ok: false, erro: "operation invalida", campo: "operation" };
  }

  const duration = Number(b.duration_ms);
  if (!Number.isFinite(duration) || duration < 0 || duration > LIMITE_DE_DURACAO_MS) {
    return { ok: false, erro: "duration_ms invalida", campo: "duration_ms" };
  }

  const tabela = typeof b.table_name === "string" ? b.table_name : null;
  const rpc = typeof b.rpc_name === "string" ? b.rpc_name : null;
  if (tabela && !NOME_VALIDO.test(tabela)) return { ok: false, erro: "table_name invalido", campo: "table_name" };
  if (rpc && !NOME_VALIDO.test(rpc)) return { ok: false, erro: "rpc_name invalido", campo: "rpc_name" };
  if (operation === "RPC" && !rpc) return { ok: false, erro: "rpc_name obrigatorio em RPC", campo: "rpc_name" };
  if (operation !== "RPC" && !tabela) return { ok: false, erro: "table_name obrigatorio", campo: "table_name" };

  const erroBruto = typeof b.error_message === "string" ? b.error_message : null;
  const errorMessage = erroBruto ? erroBruto.slice(0, TAMANHO_MAXIMO_DE_MENSAGEM) : null;

  return {
    ok: true,
    valor: {
      operation,
      table_name: operation === "RPC" ? null : tabela,
      rpc_name: operation === "RPC" ? rpc : null,
      duration_ms: Math.round(duration),
      severity: classificarSeveridade(duration, errorMessage),
      error_message: errorMessage,
    },
  };
}
