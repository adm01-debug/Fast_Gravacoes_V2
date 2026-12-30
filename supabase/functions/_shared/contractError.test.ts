import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { z } from "npm:zod@4.6.7";
import {
  CABECALHO_VERSAO,
  campo,
  CAMPO_RAIZ,
  caminhoDoCampo,
  camposDeZod,
  CODIGO_FALHA_VALIDACAO,
  resolverVersaoDeContrato,
  respostaDeContratoInvalido,
  respostaDeJsonInvalido,
  respostaDeVersaoNaoSuportada,
  STATUS_FALHA_VALIDACAO,
} from "./contractError.ts";

const CORS = { "Access-Control-Allow-Origin": "*" };
const UUID = "123e4567-e89b-12d3-a456-426614174000";

const Schema = z.object({
  nome: z.string().min(1).max(5),
  quantidade: z.number().int().positive(),
  tipo: z.enum(["a", "b"]),
  email: z.string().email(),
  id: z.string().uuid(),
  filho: z.object({ x: z.string() }).optional(),
  lista: z.array(z.string()).optional(),
}).strict();

const valido = {
  nome: "ok",
  quantidade: 2,
  tipo: "a",
  email: "a@b.co",
  id: UUID,
};

function camposDe(entrada: unknown) {
  const r = Schema.safeParse(entrada);
  if (r.success) throw new Error("esperava falha de contrato");
  return camposDeZod(r.error, entrada);
}

function porCampo(entrada: unknown): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const c of camposDe(entrada)) mapa[c.field] = c.code;
  return mapa;
}

function pedido(opts: { versao?: string; query?: string } = {}): Request {
  const url = `https://exemplo.test/fn${opts.query ?? ""}`;
  return new Request(url, {
    method: "POST",
    headers: opts.versao === undefined ? {} : { [CABECALHO_VERSAO]: opts.versao },
  });
}

// ── caminho do campo ───────────────────────────────────────────────────────

Deno.test("caminho do campo cobre raiz, aninhado e indice de array", () => {
  assertEquals(caminhoDoCampo([]), CAMPO_RAIZ);
  assertEquals(caminhoDoCampo(undefined), CAMPO_RAIZ);
  assertEquals(caminhoDoCampo(["nome"]), "nome");
  assertEquals(caminhoDoCampo(["filho", "x"]), "filho.x");
  assertEquals(caminhoDoCampo(["lista", 2]), "lista[2]");
  assertEquals(caminhoDoCampo(["recipients", 0, "email"]), "recipients[0].email");
});

// ── os tres casos que o pedido exige: ausente, tipo errado, valor vazio ────

Deno.test("campo ausente vira code 'required'", () => {
  const codes = porCampo({});
  assertEquals(codes.nome, "required");
  assertEquals(codes.quantidade, "required");
  // enum sem valor: o zod 4 emite invalid_value, nao invalid_type — o mapa olha
  // o corpo cru e normaliza os dois para 'required'.
  assertEquals(codes.tipo, "required");
  assertEquals(codes.email, "required");
  assertEquals(codes.id, "required");
});

Deno.test("tipo errado continua 'invalid_type' e nao vira 'required'", () => {
  const codes = porCampo({ ...valido, nome: 1, quantidade: "2" });
  assertEquals(codes.nome, "invalid_type");
  assertEquals(codes.quantidade, "invalid_type");
  assertEquals(codes.nome === "required", false);
});

Deno.test("null e valor presente: invalid_type, nao 'required'", () => {
  const codes = porCampo({ ...valido, nome: null });
  assertEquals(codes.nome, "invalid_type");
});

Deno.test("string vazia vira 'too_small' e nao se confunde com ausente", () => {
  const codes = porCampo({ ...valido, nome: "" });
  assertEquals(codes.nome, "too_small");
});

Deno.test("array vazio obrigatorio e texto acima do teto", () => {
  assertEquals(porCampo({ ...valido, nome: "excedido" }).nome, "too_big");
  const comLista = z.object({ itens: z.array(z.string()).min(1) });
  const r = comLista.safeParse({ itens: [] });
  if (r.success) throw new Error("esperava falha");
  assertEquals(camposDeZod(r.error, { itens: [] })[0].code, "too_small");
});

// ── demais formas de quebra do contrato ───────────────────────────────────

Deno.test("enum fora da lista, formato invalido e numero nao inteiro", () => {
  assertEquals(porCampo({ ...valido, tipo: "z" }).tipo, "invalid_value");
  assertEquals(porCampo({ ...valido, email: "sem-arroba" }).email, "invalid_format");
  assertEquals(porCampo({ ...valido, id: "nao-e-uuid" }).id, "invalid_format");
  assertEquals(porCampo({ ...valido, quantidade: 1.5 }).quantidade, "invalid_type");
});

Deno.test("chave desconhecida em .strict() aponta a propria chave", () => {
  const campos = camposDe({ ...valido, zzz: 1, www: 2 });
  assertEquals(campos.map((c) => c.field), ["www", "zzz"]);
  assertEquals(campos.every((c) => c.code === "unrecognized_key"), true);
});

Deno.test("falha aninhada e em item de array mantem o caminho", () => {
  const codes = porCampo({ ...valido, filho: { x: 9 }, lista: ["ok", 2] });
  assertEquals(codes["filho.x"], "invalid_type");
  assertEquals(codes["lista[1]"], "invalid_type");
});

Deno.test("corpo que nao e objeto aponta a raiz", () => {
  const campos = camposDe(42);
  assertEquals(campos.length, 1);
  assertEquals(campos[0].field, CAMPO_RAIZ);
  assertEquals(campos[0].code, "invalid_type");
});

Deno.test("sem o corpo cru o code do zod fica como veio", () => {
  const r = Schema.safeParse({});
  if (r.success) throw new Error("esperava falha");
  const campos = camposDeZod(r.error);
  assertEquals(campos.some((c) => c.code === "required"), false);
  assertEquals(campos.some((c) => c.code === "invalid_type"), true);
});

Deno.test("lista de campos e ordenada e sem repeticao de field+code", () => {
  const campos = camposDe({});
  const chaves = campos.map((c) => `${c.field}:${c.code}`);
  assertEquals(chaves, [...new Set(chaves)]);
  assertEquals(campos.map((c) => c.field), [...campos.map((c) => c.field)].sort());
});

Deno.test("todo campo leva mensagem nao vazia", () => {
  for (const c of camposDe({ ...valido, nome: "", email: "x", tipo: "z" })) {
    assertEquals(typeof c.message, "string");
    assertEquals(c.message.length > 0, true);
  }
});

// ── resolucao da versao de contrato ───────────────────────────────────────

Deno.test("sem cabecalho a versao e a padrao (2) e nao conta como pedida", () => {
  const r = resolverVersaoDeContrato(pedido());
  assertEquals(r.versao, 2);
  // `pedida: false` e o que deixa um endpoint escolher outro padrao proprio —
  // e o que o `erp-api` faz para nao mexer no que o ERP do cliente ja le.
  assertEquals("pedida" in r ? r.pedida : true, false);
});

Deno.test("cabecalho e query escolhem a versao, com ou sem 'v'", () => {
  assertEquals(resolverVersaoDeContrato(pedido({ versao: "2" })).versao, 2);
  assertEquals(resolverVersaoDeContrato(pedido({ versao: "v2" })).versao, 2);
  assertEquals(resolverVersaoDeContrato(pedido({ versao: "1" })).versao, 1);
  assertEquals(resolverVersaoDeContrato(pedido({ query: "?contract_version=2" })).versao, 2);
  // Cabecalho vence a query.
  assertEquals(resolverVersaoDeContrato(pedido({ versao: "1", query: "?contract_version=2" })).versao, 1);
  // Vazio = ausente, ou seja, cai no padrao.
  assertEquals(resolverVersaoDeContrato(pedido({ versao: "  " })).versao, 2);
});

Deno.test("versao inexistente e recusada em vez de cair no padrao", () => {
  for (const valor of ["3", "0", "-1", "abc", "2.5", "1,2"]) {
    const r = resolverVersaoDeContrato(pedido({ versao: valor }));
    assertEquals(r.versao, null, `versao ${valor} deveria ser recusada`);
  }
});

Deno.test("versao nao suportada responde 400 com o valor recebido", async () => {
  const res = respostaDeVersaoNaoSuportada("3", { corsHeaders: CORS, requestId: "req-9" });
  assertEquals(res.status, 400);
  const body = await res.json();
  assertEquals(body.error.code, "UNSUPPORTED_CONTRACT_VERSION");
  assertEquals(body.error.fields[0].message.includes("3"), true);
  assertEquals(body.meta.requestId, "req-9");
});

// ── shape da resposta por versao ──────────────────────────────────────────

Deno.test("v2 responde 422 com code, message e lista de campos", async () => {
  const campos = camposDe({});
  const res = respostaDeContratoInvalido({
    campos,
    ctx: { corsHeaders: CORS, requestId: "req-1", contractVersion: 2 },
  });
  assertEquals(res.status, STATUS_FALHA_VALIDACAO);
  assertEquals(res.headers.get("x-contract-version"), "2");
  assertEquals(res.headers.get("x-request-id"), "req-1");
  assertEquals(res.headers.get("Access-Control-Allow-Origin"), "*");
  assertEquals(res.headers.get("Deprecation"), null);
  const body = await res.json();
  assertEquals(body.ok, false);
  assertEquals(body.error.code, CODIGO_FALHA_VALIDACAO);
  assertEquals(typeof body.error.message, "string");
  assertEquals(Array.isArray(body.error.fields), true);
  assertEquals(body.error.fields.length, campos.length);
  for (const f of body.error.fields) {
    assertEquals(Object.keys(f).sort(), ["code", "field", "message"]);
  }
  assertEquals(body.meta.contractVersion, 2);
  assertEquals(body.meta.requestId, "req-1");
});

Deno.test("v1 segue 400 com o shape legado e marcada como obsoleta", async () => {
  const res = respostaDeContratoInvalido({
    campos: camposDe({}),
    ctx: { corsHeaders: CORS, requestId: "req-2", contractVersion: 1 },
    mensagemLegada: "Validation failed",
    detailsLegado: { _errors: [] },
  });
  assertEquals(res.status, 400);
  assertEquals(res.headers.get("Deprecation"), "true");
  assertEquals(res.headers.get("x-contract-version"), "1");
  const body = await res.json();
  assertEquals(body.error, "Validation failed");
  assertEquals(body.details, { _errors: [] });
  assertEquals(body.requestId, "req-2");
  assertEquals("ok" in body, false);
});

Deno.test("sem versao explicita a resposta e a v2: 422 no formato unico", async () => {
  const res = respostaDeContratoInvalido({ campos: camposDe({}), ctx: { corsHeaders: CORS } });
  assertEquals(res.status, 422);
  const body = await res.json();
  assertEquals(body.ok, false);
  assertEquals(body.error.code, "VALIDATION_FAILED");
  assertEquals(body.meta.contractVersion, 2);
  // A v1 so sai para quem pedir, e sai marcada como a caminho da saida.
  const v1 = respostaDeContratoInvalido({ campos: camposDe({}), ctx: { corsHeaders: CORS, contractVersion: 1 } });
  assertEquals(v1.status, 400);
  assertEquals(v1.headers.get("Deprecation"), "true");
  assertEquals(typeof (await v1.json()).error, "string");
});

Deno.test("v1 sem detailsLegado cai nos mesmos campos da v2", async () => {
  const campos = camposDe({ ...valido, nome: "" });
  const res = respostaDeContratoInvalido({ campos, ctx: { corsHeaders: CORS, contractVersion: 1 } });
  const body = await res.json();
  assertEquals(body.details, campos);
});

Deno.test("JSON ilegivel e 400 nas duas versoes, nunca 422", async () => {
  const v1 = respostaDeJsonInvalido({ corsHeaders: CORS, requestId: "r", contractVersion: 1 });
  assertEquals(v1.status, 400);
  assertEquals((await v1.json()).error, "Invalid JSON payload");

  const v2 = respostaDeJsonInvalido({ corsHeaders: CORS, requestId: "r", contractVersion: 2 });
  assertEquals(v2.status, 400);
  const body = await v2.json();
  assertEquals(body.error.code, "INVALID_JSON");
  assertEquals(body.error.fields[0].field, CAMPO_RAIZ);
});

Deno.test("campo() monta item avulso para validacao sem zod", () => {
  const c = campo("recipients[1]", "invalid_format", "E-mail inválido");
  assertEquals(c, { field: "recipients[1]", code: "invalid_format", message: "E-mail inválido" });
});

Deno.test("Sunset so aparece na v1 quando a data esta configurada", async () => {
  const anterior = Deno.env.get("CONTRACT_V1_SUNSET");
  Deno.env.set("CONTRACT_V1_SUNSET", "Wed, 31 Dec 2031 23:59:59 GMT");
  try {
    const res = respostaDeContratoInvalido({ campos: [], ctx: { corsHeaders: CORS, contractVersion: 1 } });
    assertExists(res.headers.get("Sunset"));
    await res.body?.cancel();
    const v2 = respostaDeContratoInvalido({ campos: [], ctx: { corsHeaders: CORS, contractVersion: 2 } });
    assertEquals(v2.headers.get("Sunset"), null);
    await v2.body?.cancel();
  } finally {
    if (anterior === undefined) Deno.env.delete("CONTRACT_V1_SUNSET");
    else Deno.env.set("CONTRACT_V1_SUNSET", anterior);
  }
});
