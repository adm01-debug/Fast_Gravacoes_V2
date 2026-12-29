import { z } from "npm:zod@4.6.7";

/**
 * A.13.68/69: a function validava cada ação na mão (`if (!jobId || !UUID_RE`)
 * e o payload do webhook chegava cru ao handler. Os schemas ficam aqui, num
 * módulo sem `Deno.serve`, para poderem ser testados por `deno test`.
 */

/** UUID aceito pelo Postgres em `jobs.id`. */
export const uuidSchema = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  "UUID inválido"
);

export const STATUS_DE_JOB = ["queue", "ready", "scheduled", "production", "finished", "cancelled"] as const;

export const PushBodySchema = z.object({
  jobId: uuidSchema,
  status: z.enum(STATUS_DE_JOB),
});

export const PullQuerySchema = z.object({
  categoryId: z.string().trim().min(1).max(64).optional(),
});

export const HistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(20),
});

export const SaveMappingBodySchema = z.object({
  mapping_type: z.string().trim().min(1).max(64),
  source_key: z.string().trim().min(1).max(128),
  target_key: z.string().trim().min(1).max(128),
  priority: z.coerce.number().int().min(0).max(1000).default(0),
});

export const DeleteMappingBodySchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    mapping_type: z.string().trim().min(1).max(64).optional(),
    source_key: z.string().trim().min(1).max(128).optional(),
    target_key: z.string().trim().min(1).max(128).optional(),
  })
  .refine(
    (v) => Boolean(v.id) || Boolean(v.mapping_type && v.source_key && v.target_key),
    { message: "Missing id or (mapping_type, source_key, target_key)" }
  );

/**
 * Formato que o Bitrix24 posta: `event`, `data` e, em eventos de CRM,
 * `data.FIELDS`. Campos extras passam (passthrough) porque o Bitrix muda o
 * envelope entre eventos e o handler só usa `event` e `data.FIELDS`.
 */
export const BitrixWebhookPayloadSchema = z
  .object({
    event: z.string().trim().min(1).max(64),
    data: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

/** Primeiro erro legível de um `safeParse` falho. */
export function primeiroErro(resultado: z.ZodSafeParseResult<unknown>): string {
  if (resultado.success) return "";
  const issue = resultado.error.issues[0];
  const campo = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
  return `${campo}${issue?.message ?? "payload inválido"}`;
}

/**
 * A.13.67: a function devolvia 200 em tudo, então erro de entrada do chamador
 * (campo faltando, ação inexistente) e falha de terceiro (token, banco) tinham
 * o mesmo status — `res.ok` mentia para o ERP. Mapeamento por mensagem, porque
 * os resultados das ações são objetos livres.
 */
const STATUS_POR_ERRO: Array<[string, number]> = [
  ["Missing required fields", 400],
  ["Missing id or", 400],
  ["Invalid action", 400],
  ["No authorization code provided", 400],
  ["No deal ID in webhook", 400],
  ["Invalid or expired OAuth state parameter", 400],
  ["não autenticado", 401],
  ["Deal not found", 404],
  ["Token exchange failed", 502],
  ["Falha ao remover tokens OAuth", 502],
  ["Erro ao salvar mapeamento", 502],
  ["Erro ao remover mapeamento", 502],
  ["Erro ao listar mapeamentos", 502],
];

export function statusForResult(result: unknown): number {
  if (!result || typeof result !== "object") return 200;
  const erro = (result as { error?: unknown }).error;
  if (typeof erro !== "string" || erro.trim() === "") return 200;
  const achado = STATUS_POR_ERRO.find(([prefixo]) => erro.startsWith(prefixo));
  return achado ? achado[1] : 400;
}
