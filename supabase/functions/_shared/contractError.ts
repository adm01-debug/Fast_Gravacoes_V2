/**
 * Formato único de falha de validação das Edge Functions.
 *
 * Antes desta etapa cada function inventava o seu: `{error}`, `{error, details,
 * requestId}` (`parseOrError`), `{error, codigo}` (`admin-reset-mfa`),
 * `{ok:false, error:{code,message}}` (`_shared/auth.ts`), `{success:false,error}`
 * (`tpm-notifications`) e `{erro}` (kit `promo-tarefas`) — seis shapes, todos com
 * status 400, nenhum dizendo QUAIS campos falharam. Quem consome (front, ERP,
 * provedor de webhook) não tinha como mostrar erro por campo sem adivinhar.
 *
 * Contrato v2 (novo): status 422 e um envelope só —
 *   { ok: false,
 *     error: { code: "VALIDATION_FAILED", message, fields: [{field, code, message}] },
 *     meta: { requestId, contractVersion: 2 } }
 *
 * Contrato v1 (legado): status 400 e o shape que já existia. Continua sendo o
 * padrão: integração externa (ERP, webhooks) não quebra sem pedir. O cliente
 * escolhe v2 por `x-contract-version: 2` ou `?contract_version=2`.
 *
 * JSON sintaticamente inválido NÃO é 422: continua 400 nas duas versões — o
 * corpo sequer chegou a ser um documento para validar.
 */
import type { z } from "npm:zod@4.6.7";

export const CODIGO_FALHA_VALIDACAO = "VALIDATION_FAILED";
export const STATUS_FALHA_VALIDACAO = 422;
export const MENSAGEM_FALHA_VALIDACAO = "Corpo da requisição fora do contrato.";

/** Caminho usado quando a falha é da raiz do corpo (ex.: corpo não é objeto). */
export const CAMPO_RAIZ = "body";

export const VERSOES_DE_CONTRATO = [1, 2] as const;
export type ContractVersion = (typeof VERSOES_DE_CONTRATO)[number];
/**
 * Versão usada quando o pedido não escolhe nenhuma.
 *
 * É 2: toda falha de validação sai em `422` com `code`/`message`/`fields`, sem
 * o chamador precisar pedir. A v1 (`400` + `{error, details}`) continua
 * atendida por quem manda `x-contract-version: 1` (ou `?contract_version=1`) —
 * é a compatibilidade retroativa enquanto ela é descontinuada, e as respostas
 * dela saem com `Deprecation: true` e, se `CONTRACT_V1_SUNSET` estiver
 * configurado, com `Sunset`.
 *
 * Quem depende do `400` antigo e não pode mudar passa a versão no cabeçalho; é
 * o que o `erp-api` faz por padrão, porque quem o chama é o ERP do cliente.
 */
export const VERSAO_DE_CONTRATO_PADRAO: ContractVersion = 2;

export const CABECALHO_VERSAO = "x-contract-version";
export const QUERY_VERSAO = "contract_version";

export interface CampoInvalido {
  /** Caminho do campo: `recipients[2].email`, ou `body` para a raiz. */
  field: string;
  /** Código estável — não depende da mensagem, que muda com o idioma do zod. */
  code: string;
  message: string;
}

type IssueLike = {
  code?: string;
  path?: PropertyKey[];
  message: string;
  keys?: string[];
};

/** `["recipients", 2, "email"]` → `recipients[2].email`; `[]` → `body`. */
export function caminhoDoCampo(path: readonly PropertyKey[] | undefined): string {
  if (!path || path.length === 0) return CAMPO_RAIZ;
  let saida = "";
  for (const parte of path) {
    if (typeof parte === "number") saida += `[${parte}]`;
    else saida += saida ? `.${String(parte)}` : String(parte);
  }
  return saida || CAMPO_RAIZ;
}

/** Caminha no corpo cru para saber se a chave existe. `undefined` = ausente. */
function valorNoCaminho(bruto: unknown, path: readonly PropertyKey[]): unknown {
  let atual: unknown = bruto;
  for (const parte of path) {
    if (atual === null || typeof atual !== "object") return undefined;
    atual = (atual as Record<PropertyKey, unknown>)[parte];
  }
  return atual;
}

/**
 * Converte as issues do zod na lista de campos do contrato.
 *
 * `bruto` é o corpo recebido: o zod 4 não expõe `received`/`input` nas issues,
 * então "campo ausente" (`required`) só se distingue de "tipo errado"
 * (`invalid_type`) olhando o valor cru no caminho. `null` é valor presente e
 * continua `invalid_type` — e não `required`.
 */
export function camposDeZod(erro: z.ZodError | { issues: IssueLike[] }, bruto?: unknown): CampoInvalido[] {
  const campos: CampoInvalido[] = [];

  for (const issue of (erro.issues ?? []) as IssueLike[]) {
    const path = issue.path ?? [];

    // `.strict()`: a issue vem na raiz com a lista de chaves em `keys`.
    if (issue.code === "unrecognized_keys" && Array.isArray(issue.keys)) {
      for (const chave of issue.keys) {
        campos.push({
          field: caminhoDoCampo([...path, chave]),
          code: "unrecognized_key",
          message: issue.message,
        });
      }
      continue;
    }

    let code = issue.code ?? "custom";
    // `bruto === undefined` = chamador não passou o corpo: sem ele não há como
    // separar ausente de tipo errado, e o código do zod fica como está.
    const ausente =
      bruto !== undefined && path.length > 0 && valorNoCaminho(bruto, path) === undefined;
    if (ausente && (code === "invalid_type" || code === "invalid_value")) code = "required";

    campos.push({ field: caminhoDoCampo(path), code, message: issue.message });
  }

  // Dedup por field+code (union/refine repetem o mesmo campo) e ordem estável,
  // para a resposta não depender da ordem interna do zod.
  const vistos = new Set<string>();
  return campos
    .filter((c) => {
      const chave = `${c.field}\u0000${c.code}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    })
    .sort((a, b) => (a.field === b.field ? a.code.localeCompare(b.code) : a.field.localeCompare(b.field)));
}

/** Um campo avulso, para validação feita à mão (sem zod). */
export function campo(field: string, code: string, message: string): CampoInvalido {
  return { field, code, message };
}

/**
 * Campos a partir de mensagens de um validador que NÃO usa zod — as do kit
 * `promo-tarefas` (`"payload.cliente: obrigatorio e ausente"`) e as dos
 * validadores próprios do `query-telemetry` e do `external-db-bridge`.
 *
 * Divide no primeiro `": "`: o que vem antes é o campo, o que vem depois é a
 * mensagem. Sem `": "`, a mensagem inteira fica em `body` — é o caso de uma
 * recusa que não aponta para campo nenhum.
 */
export function camposDeTextos(mensagens: readonly string[], code = "invalid"): CampoInvalido[] {
  const vistos = new Set<string>();
  const campos: CampoInvalido[] = [];
  for (const bruta of mensagens) {
    const texto = String(bruta);
    const corte = texto.indexOf(": ");
    const field = corte > 0 ? texto.slice(0, corte) : CAMPO_RAIZ;
    const message = corte > 0 ? texto.slice(corte + 2) : texto;
    const chave = `${field}\u0000${message}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    campos.push({ field, code, message });
  }
  return campos;
}

export type ResolucaoDeVersao =
  | { versao: ContractVersion; pedida: boolean }
  | { versao: null; valorRecebido: string };

/**
 * Versão pedida pelo cliente. Ausente → v1 (legado). Valor que não é 1 nem 2 →
 * recusa explícita: o cliente pediu um contrato que não existe, e responder no
 * formato errado seria pior que falhar.
 */
export function resolverVersaoDeContrato(req: Request): ResolucaoDeVersao {
  let cru = req.headers.get(CABECALHO_VERSAO);
  if (cru === null) {
    try {
      cru = new URL(req.url).searchParams.get(QUERY_VERSAO);
    } catch {
      cru = null;
    }
  }
  if (cru === null || cru.trim() === "") {
    return { versao: VERSAO_DE_CONTRATO_PADRAO, pedida: false };
  }
  const limpo = cru.trim().replace(/^v/i, "");
  const numero = Number(limpo);
  if (!Number.isInteger(numero) || !(VERSOES_DE_CONTRATO as readonly number[]).includes(numero)) {
    return { versao: null, valorRecebido: cru };
  }
  return { versao: numero as ContractVersion, pedida: true };
}

export interface ContextoDeResposta {
  corsHeaders: Record<string, string>;
  requestId?: string;
  /** Ausente = v1, o padrão legado. */
  contractVersion?: ContractVersion;
}

<<<<<<< HEAD

// Le a env sem depender do global Deno tipado (o tsc do painel tambem
// compila este arquivo) e sem derrubar a resposta quando o teste roda sem
// --allow-env: nesse caso get lanca NotCapable, nao devolve undefined.
function lerEnv(nome: string): string | undefined {
  try {
    const d = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno;
    return d?.env?.get(nome) ?? undefined;
  } catch {
    return undefined;
  }
=======
/**
 * Lê uma variável de ambiente sem citar `Deno` como global.
 *
 * Este arquivo chega ao `tsc` do Quality Gate: `src/test/webhookFuzz.test.ts`
 * importa `_shared/contracts.ts`, que importa este módulo, e
 * `tsconfig.app.json` inclui `src` — então o typecheck roda aqui sem os tipos
 * do Deno e acusa `TS2304: Cannot find name 'Deno'`. O acesso por `globalThis`
 * atravessa os dois mundos: no Deno devolve o valor, no navegador, undefined.
 */
function lerEnv(nome: string): string | undefined {
  const g = globalThis as { Deno?: { env?: { get(n: string): string | undefined } } };
  return g.Deno?.env?.get(nome);
>>>>>>> cd36c6d0bf (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)
}

function cabecalhos(ctx: ContextoDeResposta, versao: ContractVersion): Record<string, string> {
  const base: Record<string, string> = {
    ...ctx.corsHeaders,
    "Content-Type": "application/json",
    "x-contract-version": String(versao),
  };
  if (ctx.requestId) base["x-request-id"] = ctx.requestId;
  if (versao === 1) {
    // RFC 9745: a v1 segue atendida, mas está marcada como a caminho da saída.
    base["Deprecation"] = "true";
    const sunset = lerEnv("CONTRACT_V1_SUNSET");
    if (sunset) base["Sunset"] = sunset;
  }
  return base;
}

/**
 * Resposta de falha de validação na versão pedida.
 *
 * `detailsLegado` preserva byte a byte o `details` que a v1 já devolvia (o
 * `error.format()` do zod). Sem ele, a v1 cai nos mesmos `fields` da v2.
 */
export function respostaDeContratoInvalido(opts: {
  campos: CampoInvalido[];
  ctx: ContextoDeResposta;
  message?: string;
  code?: string;
  detailsLegado?: unknown;
  mensagemLegada?: string;
}): Response {
  const versao = opts.ctx.contractVersion ?? VERSAO_DE_CONTRATO_PADRAO;
  const message = opts.message ?? MENSAGEM_FALHA_VALIDACAO;
  const code = opts.code ?? CODIGO_FALHA_VALIDACAO;

  if (versao === 1) {
    return new Response(
      JSON.stringify({
        error: opts.mensagemLegada ?? message,
        details: opts.detailsLegado !== undefined ? opts.detailsLegado : opts.campos,
        requestId: opts.ctx.requestId,
      }),
      { status: 400, headers: cabecalhos(opts.ctx, 1) },
    );
  }

  return new Response(
    JSON.stringify({
      ok: false,
      error: { code, message, fields: opts.campos },
      meta: { requestId: opts.ctx.requestId, contractVersion: 2 },
    }),
    { status: STATUS_FALHA_VALIDACAO, headers: cabecalhos(opts.ctx, 2) },
  );
}

/** 400 para versão de contrato que não existe. Mesmo shape nas duas versões. */
export function respostaDeVersaoNaoSuportada(valorRecebido: string, ctx: ContextoDeResposta): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      error: {
        code: "UNSUPPORTED_CONTRACT_VERSION",
        message: `Versão de contrato não suportada. Use ${VERSOES_DE_CONTRATO.join(" ou ")}.`,
        fields: [campo(CABECALHO_VERSAO, "unsupported", `Recebido: ${valorRecebido}`)],
      },
      meta: { requestId: ctx.requestId, contractVersion: null },
    }),
    {
      status: 400,
      headers: {
        ...ctx.corsHeaders,
        "Content-Type": "application/json",
        ...(ctx.requestId ? { "x-request-id": ctx.requestId } : {}),
      },
    },
  );
}

/** 400 de JSON ilegível — igual nas duas versões, não é falha de contrato. */
export function respostaDeJsonInvalido(ctx: ContextoDeResposta, mensagem = "Invalid JSON payload"): Response {
  const versao = ctx.contractVersion ?? VERSAO_DE_CONTRATO_PADRAO;
  if (versao === 1) {
    return new Response(JSON.stringify({ error: mensagem, details: null, requestId: ctx.requestId }), {
      status: 400,
      headers: cabecalhos(ctx, 1),
    });
  }
  return new Response(
    JSON.stringify({
      ok: false,
      error: { code: "INVALID_JSON", message: mensagem, fields: [campo(CAMPO_RAIZ, "invalid_json", mensagem)] },
      meta: { requestId: ctx.requestId, contractVersion: 2 },
    }),
    { status: 400, headers: cabecalhos(ctx, 2) },
  );
}
