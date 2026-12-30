/**
 * Testes de contrato dos endpoints que ainda respondiam falha de validação em
 * formato próprio: `csp-report`, `image-optimizer`, `query-telemetry`,
 * `external-db-bridge` e o kit `promo-tarefas` (`eventos-inbox`).
 *
 * Depois desta rodada, TODA falha de validação do projeto sai no mesmo formato
 * — `code`, `message` e a lista de campos — na v2 (422), com a v1 (400 +
 * `{error}`) mantida para quem já consumia.
 *
 * Os quatro casos do pedido (válido, campo ausente, tipo incorreto, valor
 * vazio) são exercitados por endpoint; os casos de envelope e versão vivem em
 * `contractError.test.ts`.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  campo as campoInvalido,
  camposDeTextos,
  camposDeZod,
  respostaDeContratoInvalido,
} from "./contractError.ts";
import {
  createOperatorSchema,
  cspReportSchema,
  imageOptimizerQuerySchema,
  updateOperatorSchema,
} from "./validation.ts";
import { validarCorpoDeTelemetria } from "./queryTelemetryRules.ts";
import { validateBridgeRequest } from "../external-db-bridge/policy.ts";
import { conferirEnvelopeV2 } from "./promo-tarefas/envelope.ts";
import { ERPJobRequestSchema, respostaDeContratoErp, validateContract } from "./contracts.ts";

const CORS = { "Access-Control-Allow-Origin": "*" };

/** A resposta do formato único, do jeito que o chamador a recebe na v2. */
async function envelopeV2(campos: Parameters<typeof respostaDeContratoInvalido>[0]["campos"]) {
  const r = respostaDeContratoInvalido({ campos, ctx: { corsHeaders: CORS, contractVersion: 2 } });
  return { status: r.status, corpo: await r.json() };
}

// ── camposDeTextos: a ponte dos validadores que não usam zod ──────────────

Deno.test("camposDeTextos: separa campo e mensagem no primeiro ': '", () => {
  const campos = camposDeTextos([
    "payload.cliente: obrigatorio e ausente",
    "payload.itens[0].sku: esperava string, veio number",
  ]);
  assertEquals(campos.map((c) => c.field), ["payload.cliente", "payload.itens[0].sku"]);
  assertEquals(campos[0].message, "obrigatorio e ausente");
  assertEquals(campos[1].message, "esperava string, veio number");
  assertEquals(campos[0].code, "invalid");
});

Deno.test("camposDeTextos: mensagem sem campo cai na raiz e repetida entra uma vez só", () => {
  assertEquals(camposDeTextos(["falhou geral"])[0].field, "body");
  assertEquals(camposDeTextos(["falhou geral"])[0].message, "falhou geral");
  assertEquals(camposDeTextos(["a: x", "a: x", "a: y"]).length, 2);
  // Dois-pontos sem espaço depois não é separador de campo (ex.: uma URL).
  assertEquals(camposDeTextos(["https://exemplo.test/a"])[0].field, "body");
});

// ── image-optimizer (parâmetros de query) ─────────────────────────────────

Deno.test("image-optimizer: ausente e vazio caem no padrão de antes", () => {
  const vazio = imageOptimizerQuerySchema.safeParse({});
  assertEquals(vazio.success && vazio.data.maxDimension, 1920);
  assertEquals(vazio.success && vazio.data.quality, 82);
  const sosQuality = imageOptimizerQuerySchema.safeParse({ quality: "50" });
  assertEquals(sosQuality.success && sosQuality.data.quality, 50);
  assertEquals(sosQuality.success && sosQuality.data.maxDimension, 1920);
});

Deno.test("image-optimizer: valor que não é número e faixa estourada passam a ser recusados", () => {
  // Antes `?quality=abc` virava 82 e `?maxDimension=99999` virava 4096, calado.
  const naoNumero = imageOptimizerQuerySchema.safeParse({ quality: "abc" });
  assertEquals(naoNumero.success, false);
  const foraDaFaixa = imageOptimizerQuerySchema.safeParse({ maxDimension: "99999" });
  assertEquals(foraDaFaixa.success, false);
  assertEquals(imageOptimizerQuerySchema.safeParse({ quality: "0" }).success, false);
  assertEquals(imageOptimizerQuerySchema.safeParse({ quality: "101" }).success, false);
  assertEquals(imageOptimizerQuerySchema.safeParse({ maxDimension: "319" }).success, false);
  // Negativo e decimal não são inteiro em texto.
  assertEquals(imageOptimizerQuerySchema.safeParse({ quality: "-5" }).success, false);
  assertEquals(imageOptimizerQuerySchema.safeParse({ quality: "82.5" }).success, false);
  // Limites exatos continuam aceitos.
  assertEquals(imageOptimizerQuerySchema.safeParse({ maxDimension: "320", quality: "1" }).success, true);
  assertEquals(imageOptimizerQuerySchema.safeParse({ maxDimension: "4096", quality: "100" }).success, true);
});

Deno.test("image-optimizer: a recusa sai no formato único, com o campo nomeado", async () => {
  const bruto = { quality: "abc", maxDimension: undefined };
  const r = imageOptimizerQuerySchema.safeParse(bruto);
  assertEquals(r.success, false);
  const { status, corpo } = await envelopeV2(camposDeZod(r.error!, bruto));
  assertEquals(status, 422);
  assertEquals(corpo.error.code, "VALIDATION_FAILED");
  assertEquals(corpo.error.fields.map((f: { field: string }) => f.field), ["quality"]);
});

// ── query-telemetry ───────────────────────────────────────────────────────

const TELEMETRIA_OK = { operation: "GET", table_name: "jobs", duration_ms: 120 };

Deno.test("query-telemetry: corpo válido passa e a severidade é recalculada no servidor", () => {
  const r = validarCorpoDeTelemetria(TELEMETRIA_OK);
  assertEquals(r.ok, true);
  assertEquals(r.valor?.severity, "normal");
  // O cliente não escolhe a severidade: mandar 'error' não muda nada.
  const forjado = validarCorpoDeTelemetria({ ...TELEMETRIA_OK, severity: "error" });
  assertEquals(forjado.valor?.severity, "normal");
});

Deno.test("query-telemetry: cada recusa diz qual é o campo", () => {
  assertEquals(validarCorpoDeTelemetria(null).campo, "body");
  // Tipo incorreto na raiz.
  assertEquals(validarCorpoDeTelemetria("texto").campo, "body");
  // Campo ausente.
  assertEquals(validarCorpoDeTelemetria({ table_name: "jobs", duration_ms: 1 }).campo, "operation");
  assertEquals(validarCorpoDeTelemetria({ operation: "GET", duration_ms: 1 }).campo, "table_name");
  assertEquals(validarCorpoDeTelemetria({ operation: "RPC", duration_ms: 1 }).campo, "rpc_name");
  // Valor vazio.
  assertEquals(validarCorpoDeTelemetria({ ...TELEMETRIA_OK, operation: "" }).campo, "operation");
  assertEquals(validarCorpoDeTelemetria({ ...TELEMETRIA_OK, table_name: "" }).campo, "table_name");
  // Tipo incorreto em campo conhecido.
  assertEquals(validarCorpoDeTelemetria({ ...TELEMETRIA_OK, duration_ms: "rapido" }).campo, "duration_ms");
  // Fora da faixa.
  assertEquals(validarCorpoDeTelemetria({ ...TELEMETRIA_OK, duration_ms: -1 }).campo, "duration_ms");
  assertEquals(validarCorpoDeTelemetria({ ...TELEMETRIA_OK, duration_ms: 999_999_999 }).campo, "duration_ms");
});

Deno.test("query-telemetry: v1 mantém 400 e `error`, v2 traz 422 com o campo", async () => {
  const recusa = validarCorpoDeTelemetria({ operation: "DROP", duration_ms: 1 });
  const campos = [campoInvalido(recusa.campo!, "invalid", recusa.erro!)];

  const v1 = respostaDeContratoInvalido({
    campos,
    ctx: { corsHeaders: CORS, contractVersion: 1 },
    mensagemLegada: recusa.erro,
  });
  assertEquals(v1.status, 400);
  assertEquals((await v1.json()).error, "operation invalida");

  const { status, corpo } = await envelopeV2(campos);
  assertEquals(status, 422);
  assertEquals(corpo.error.fields[0].field, "operation");
  assertEquals(corpo.error.fields[0].message, "operation invalida");
});

// ── external-db-bridge ────────────────────────────────────────────────────

Deno.test("external-db-bridge: pedido válido passa", () => {
  assertEquals(validateBridgeRequest({ action: "select", table: "jobs" }).valid, true);
});

Deno.test("external-db-bridge: cada recusa de contrato diz qual é o campo", () => {
  // Tipo incorreto na raiz e corpo ausente.
  assertEquals(validateBridgeRequest(null).campo, "body");
  assertEquals(validateBridgeRequest("texto").campo, "body");
  // Campo ausente.
  assertEquals(validateBridgeRequest({}).campo, "action");
  assertEquals(validateBridgeRequest({ action: "select" }).campo, "table");
  assertEquals(validateBridgeRequest({ action: "rpc" }).campo, "rpc");
  // Valor vazio.
  assertEquals(validateBridgeRequest({ action: "" }).campo, "action");
  assertEquals(validateBridgeRequest({ action: "select", table: "" }).campo, "table");
  // Fora da allowlist.
  assertEquals(validateBridgeRequest({ action: "drop" }).campo, "action");
  assertEquals(validateBridgeRequest({ action: "select", table: "user_roles" }).campo, "table");
  assertEquals(validateBridgeRequest({ action: "rpc", rpc: "pg_sleep" }).campo, "rpc");
});

Deno.test("external-db-bridge: recusa de params aponta para o campo dentro de params", () => {
  const match = validateBridgeRequest({ action: "update", table: "jobs", params: { match: "id=1" } });
  assertEquals(match.valid, false);
  assertEquals(match.campo, "params.match");
  const dados = validateBridgeRequest({ action: "insert", table: "jobs", params: { data: "nao sou objeto" } });
  assertEquals(dados.valid, false);
  assertEquals(dados.campo, "params.data");
});

Deno.test("external-db-bridge: v1 mantém 400 e `error`, v2 traz 422 com o campo", async () => {
  const recusa = validateBridgeRequest({ action: "select", table: "user_roles" });
  const campos = [campoInvalido(recusa.campo!, "invalid", recusa.error!)];

  const v1 = respostaDeContratoInvalido({
    campos,
    ctx: { corsHeaders: CORS, contractVersion: 1 },
    mensagemLegada: recusa.error,
  });
  assertEquals(v1.status, 400);
  assertEquals((await v1.json()).error, "Tabela não permitida");

  const { status, corpo } = await envelopeV2(campos);
  assertEquals(status, 422);
  assertEquals(corpo.error.fields[0].field, "table");
});

// ── promo-tarefas / eventos-inbox ─────────────────────────────────────────

Deno.test("eventos-inbox: o envelope v2 aponta o campo de cada recusa", () => {
  const ids = { pedido_id: "11111111-1111-4111-8111-111111111111" };
  const correlacao = "22222222-2222-4222-8222-222222222222";
  const corpoOk = { versao: 2, ocorrido_em: "2026-01-01T00:00:00.000Z" };

  assertEquals(conferirEnvelopeV2({ corpo: corpoOk, ids, correlacao_id: correlacao }), null);
  // Campo ausente.
  assertEquals(conferirEnvelopeV2({ corpo: corpoOk, ids }), "correlacao_ausente");
  assertEquals(
    conferirEnvelopeV2({ corpo: { ocorrido_em: corpoOk.ocorrido_em }, ids, correlacao_id: correlacao }),
    "contrato_versao_ausente",
  );
  assertEquals(
    conferirEnvelopeV2({ corpo: { versao: 2 }, ids, correlacao_id: correlacao }),
    "ocorrido_em_ausente",
  );
  assertEquals(conferirEnvelopeV2({ corpo: corpoOk, ids: {}, correlacao_id: correlacao }), "ids_ausentes");
  // Valor vazio e tipo incorreto.
  assertEquals(conferirEnvelopeV2({ corpo: corpoOk, ids, correlacao_id: "" }), "correlacao_ausente");
  assertEquals(
    conferirEnvelopeV2({ corpo: { ...corpoOk, versao: "2" }, ids, correlacao_id: correlacao }),
    "contrato_versao_ausente",
  );
  assertEquals(
    conferirEnvelopeV2({ corpo: { ...corpoOk, ocorrido_em: "" }, ids, correlacao_id: correlacao }),
    "ocorrido_em_ausente",
  );
});

Deno.test("eventos-inbox: detalhes do contrato viram campos nomeados", () => {
  // É o que o handler passa para `campos` no 422 de `contrato_invalido`.
  const campos = camposDeTextos(
    ["payload.ids.pedido_id: obrigatorio e ausente", "payload.dados.valor: menor que o minimo 0"],
    "contrato_invalido",
  );
  assertEquals(campos.map((c) => c.field), ["payload.ids.pedido_id", "payload.dados.valor"]);
  assertEquals(campos[0].code, "contrato_invalido");
});

// ── csp-report ────────────────────────────────────────────────────────────

const CSP_OK = {
  "csp-report": {
    "document-uri": "https://exemplo.test/app",
    "violated-directive": "script-src-elem",
    "blocked-uri": "https://cdn.terceiro.test/x.js",
    disposition: "enforce",
  },
};

Deno.test("csp-report: relatório do navegador passa, inclusive o mínimo", () => {
  assertEquals(cspReportSchema.safeParse(CSP_OK).success, true);
  // O navegador pode mandar o objeto vazio: todos os campos são opcionais.
  assertEquals(cspReportSchema.safeParse({ "csp-report": {} }).success, true);
  // `blocked-uri` numérico é aceito de propósito (alguns navegadores mandam).
  assertEquals(
    cspReportSchema.safeParse({ "csp-report": { "blocked-uri": 0 } }).success,
    true,
  );
});

Deno.test("csp-report: campo ausente, tipo incorreto e valor vazio", () => {
  // A chave `csp-report` é o que define o relatório: sem ela, não é um.
  const semChave = cspReportSchema.safeParse({});
  assertEquals(semChave.success, false);
  assertEquals(camposDeZod(semChave.error!, {})[0].field, "csp-report");
  assertEquals(camposDeZod(semChave.error!, {})[0].code, "required");
  // Tipo incorreto: a raiz não é objeto, e o relatório não é objeto.
  assertEquals(camposDeZod(cspReportSchema.safeParse("x").error!, "x")[0].field, "body");
  const naoObjeto = { "csp-report": "violou" };
  assertEquals(camposDeZod(cspReportSchema.safeParse(naoObjeto).error!, naoObjeto)[0].code, "invalid_type");
  // Valor vazio em campo declarado continua passando (string vazia é string).
  assertEquals(cspReportSchema.safeParse({ "csp-report": { referrer: "" } }).success, true);
  // Mas `disposition` fora do enum não.
  const enumRuim = { "csp-report": { disposition: "qualquer" } };
  assertEquals(camposDeZod(cspReportSchema.safeParse(enumRuim).error!, enumRuim)[0].field, "csp-report.disposition");
});

Deno.test("csp-report: a recusa sai em 422 no formato único", async () => {
  const r = cspReportSchema.safeParse({});
  const { status, corpo } = await envelopeV2(camposDeZod(r.error!, {}));
  assertEquals(status, 422);
  assertEquals(corpo.ok, false);
  assertEquals(corpo.error.code, "VALIDATION_FAILED");
  assertEquals(corpo.error.fields[0].field, "csp-report");
  assertEquals(corpo.meta.contractVersion, 2);
});

// ── erp-api: versionamento v1/v2 da recusa de contrato ────────────────────

function pedidoErp(versao?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (versao) headers["x-contract-version"] = versao;
  return new Request("https://exemplo.test/erp-api/jobs", { method: "POST", headers });
}

// `client` vazio (valor vazio), `quantity` negativa (fora da faixa) e os
// demais obrigatórios ausentes — os três casos do pedido num pedido só.
const JOB_TORTO = { client: "", quantity: -5 };

Deno.test("erp-api: sem header a recusa continua na v1 (o ERP do cliente não muda)", async () => {
  const v = await validateContract(ERPJobRequestSchema, JOB_TORTO);
  assertEquals(v.success, false);
  const escolha = respostaDeContratoErp({
    req: pedidoErp(),
    details: (v as { details: unknown }).details,
    message: "Invalid job data",
    issues: (v as { issues: Parameters<typeof camposDeZod>[0] }).issues,
    corpo: JOB_TORTO,
    corsHeaders: CORS,
  });
  assertEquals("versao1" in escolha, true);
});

Deno.test("erp-api: com x-contract-version 2 a mesma recusa sai em 422 com os campos", async () => {
  const v = await validateContract(ERPJobRequestSchema, JOB_TORTO);
  const escolha = respostaDeContratoErp({
    req: pedidoErp("2"),
    details: (v as { details: unknown }).details,
    message: "Invalid job data",
    issues: (v as { issues: Parameters<typeof camposDeZod>[0] }).issues,
    corpo: JOB_TORTO,
    corsHeaders: CORS,
  });
  assertEquals("resposta" in escolha, true);
  const resposta = (escolha as { resposta: Response }).resposta;
  assertEquals(resposta.status, 422);
  const corpo = await resposta.json();
  assertEquals(corpo.error.code, "VALIDATION_FAILED");
  // Campo ausente e valor fora da faixa aparecem nomeados, não só no `format()`.
  const campos: Record<string, string> = {};
  for (const f of corpo.error.fields as Array<{ field: string; code: string }>) campos[f.field] = f.code;
  assertEquals(campos.client, "too_small");
  assertEquals(campos.quantity, "too_small");
  // Os obrigatorios que nem vieram aparecem separados, como "required".
  assertEquals(campos.order_number, "required");
  assertEquals(campos.technique_id, "required");
});

Deno.test("erp-api: versão de contrato que não existe é recusada, não cai calada na v1", async () => {
  const v = await validateContract(ERPJobRequestSchema, JOB_TORTO);
  const escolha = respostaDeContratoErp({
    req: pedidoErp("9"),
    details: (v as { details: unknown }).details,
    message: "Invalid job data",
    issues: (v as { issues: Parameters<typeof camposDeZod>[0] }).issues,
    corpo: JOB_TORTO,
    corsHeaders: CORS,
  });
  assertEquals("versaoInvalida" in escolha, true);
  assertEquals((escolha as { versaoInvalida: string }).versaoInvalida, "9");
});

// ── create-operator / update-operator ─────────────────────────────────────

Deno.test("operadores: pedido valido passa nos dois schemas", () => {
  const criar = {
    email: "op@exemplo.test",
    password: "Senha#Forte123",
    full_name: "Ana Souza",
    phone: "11999990000",
  };
  assertEquals(createOperatorSchema.safeParse(criar).success, true);
  assertEquals(
    updateOperatorSchema.safeParse({
      operator_id: "11111111-1111-4111-8111-111111111111",
      full_name: "Ana Souza",
    }).success,
    true,
  );
});

Deno.test("operadores: campo ausente, tipo incorreto e valor vazio saem nomeados", () => {
  const semNada = createOperatorSchema.safeParse({});
  assertEquals(semNada.success, false);
  const faltando = camposDeZod(semNada.error!, {}).map((c) => `${c.field}:${c.code}`);
  // Todos os obrigatorios aparecem como `required`, não só o primeiro.
  assertEquals(faltando.includes("email:required"), true);
  assertEquals(faltando.includes("password:required"), true);
  assertEquals(faltando.includes("full_name:required"), true);

  // Tipo incorreto.
  const tipo = { email: 42, password: "Senha#Forte123", full_name: "Ana Souza" };
  assertEquals(camposDeZod(createOperatorSchema.safeParse(tipo).error!, tipo)[0].field, "email");

  // Valor vazio.
  const vazio = { email: "", password: "", full_name: "" };
  const campos = camposDeZod(createOperatorSchema.safeParse(vazio).error!, vazio).map((c) => c.field);
  assertEquals(campos.includes("email"), true);
  assertEquals(campos.includes("full_name"), true);

  // `operator_id` fora do formato de UUID.
  const uuidRuim = { operator_id: "nao-e-uuid", full_name: "Ana Souza" };
  assertEquals(
    camposDeZod(updateOperatorSchema.safeParse(uuidRuim).error!, uuidRuim)[0].field,
    "operator_id",
  );
});

// ── o padrao do projeto: 422 sem ninguem precisar pedir ───────────────────

Deno.test("padrao do projeto: sem cabecalho a falha de validacao sai em 422", async () => {
  const bruto = { operator_id: "nao-e-uuid", full_name: "Ana Souza" };
  const campos = camposDeZod(updateOperatorSchema.safeParse(bruto).error!, bruto);

  // Sem `contractVersion` no contexto e sem cabecalho no pedido.
  const padrao = respostaDeContratoInvalido({ campos, ctx: { corsHeaders: CORS } });
  assertEquals(padrao.status, 422);
  const corpo = await padrao.json();
  assertEquals(corpo.ok, false);
  assertEquals(corpo.error.code, "VALIDATION_FAILED");
  assertEquals(corpo.meta.contractVersion, 2);
  // A v2 nao sai marcada como obsoleta; a v1 sim.
  assertEquals(padrao.headers.get("Deprecation"), null);

  const v1 = respostaDeContratoInvalido({
    campos,
    ctx: { corsHeaders: CORS, contractVersion: 1 },
    mensagemLegada: "Corpo inválido",
  });
  assertEquals(v1.status, 400);
  assertEquals((await v1.json()).error, "Corpo inválido");
  assertEquals(v1.headers.get("Deprecation"), "true");
});

Deno.test("padrao do projeto: o erp-api e a unica excecao, e so sem cabecalho", async () => {
  const v = await validateContract(ERPJobRequestSchema, JOB_TORTO);
  const comum = (req: Request) =>
    respostaDeContratoErp({
      req,
      details: (v as { details: unknown }).details,
      message: "Invalid job data",
      issues: (v as { issues: Parameters<typeof camposDeZod>[0] }).issues,
      corpo: JOB_TORTO,
      corsHeaders: CORS,
    });

  // Sem cabecalho o ERP continua recebendo a v1 — e o que ele ja le.
  assertEquals("versao1" in comum(pedidoErp()), true);
  // Pedindo a v2, recebe o 422 do formato unico.
  const escolha = comum(pedidoErp("2"));
  assertEquals("resposta" in escolha, true);
  assertEquals((escolha as { resposta: Response }).resposta.status, 422);
});
