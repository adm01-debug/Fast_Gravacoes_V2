import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createOperatorSchema, parseOrError, pushNotificationPayloadSchema, updateOperatorSchema } from './validation.ts';

// Etapa 065. Antes deste esquema, `update-operator` lia o corpo cru com a unica
// checagem `if (!operator_id)`: qualquer string chegava ao `.eq('id', ...)` e o
// nome entrava no perfil sem limite de tamanho.

const UUID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';

Deno.test('updateOperatorSchema aceita o corpo que a tela de edicao envia', () => {
  const r = updateOperatorSchema.safeParse({ operator_id: UUID, full_name: 'Maria Souza', phone: '(11) 99999-0000' });
  assertEquals(r.success, true);
});

Deno.test('updateOperatorSchema recusa id que nao e uuid', () => {
  for (const id of ['', 'abc', '123', 'or 1=1', `${UUID} `]) {
    const r = updateOperatorSchema.safeParse({ operator_id: id, full_name: 'Maria' });
    assertEquals(r.success, false, `deveria recusar: ${JSON.stringify(id)}`);
  }
});

Deno.test('updateOperatorSchema recusa nome vazio ou so espaco', () => {
  for (const nome of ['', '   ', '\t']) {
    const r = updateOperatorSchema.safeParse({ operator_id: UUID, full_name: nome });
    assertEquals(r.success, false, `deveria recusar: ${JSON.stringify(nome)}`);
  }
});

Deno.test('updateOperatorSchema recusa nome e telefone absurdamente longos', () => {
  assertEquals(updateOperatorSchema.safeParse({ operator_id: UUID, full_name: 'a'.repeat(121) }).success, false);
  assertEquals(
    updateOperatorSchema.safeParse({ operator_id: UUID, full_name: 'Maria', phone: '9'.repeat(31) }).success,
    false,
  );
});

Deno.test('updateOperatorSchema tira espaco das pontas e aceita telefone ausente', () => {
  const r = updateOperatorSchema.safeParse({ operator_id: UUID, full_name: '  Maria Souza  ' });
  assertEquals(r.success, true);
  if (r.success) {
    assertEquals(r.data.full_name, 'Maria Souza');
    assertEquals(r.data.phone, undefined);
  }
});

Deno.test('updateOperatorSchema aceita telefone nulo, como a tela envia quando o campo fica vazio', () => {
  assertEquals(updateOperatorSchema.safeParse({ operator_id: UUID, full_name: 'Maria', phone: null }).success, true);
});

// A.10.56. Antes deste esquema, `send-push-notification` desestruturava o JSON
// cru: titulo sem teto entrava no registro e `data` levava qualquer tamanho
// para dentro do payload cifrado de cada inscricao.

Deno.test('pushNotificationPayloadSchema aceita os corpos que o app envia', () => {
  const corpos = [
    { user_id: UUID, title: 'Teste de Notifica\u00e7\u00e3o', body: 'Tudo funcionando!', data: { url: '/security' } },
    { user_id: UUID, title: 'Teste', body: 'Mensagem', icon: '/pwa-icons/icon-192x192.png' },
    { broadcast: true, title: 'Aviso', body: 'Para todos', data: { tipo: 'geral' } },
  ];
  for (const corpo of corpos) {
    const r = pushNotificationPayloadSchema.safeParse(corpo);
    assertEquals(r.success, true, `deveria aceitar: ${JSON.stringify(corpo)}`);
  }
});

Deno.test('pushNotificationPayloadSchema recusa titulo ou mensagem vazios', () => {
  for (const parcial of [{ title: '' }, { title: '   ' }, { body: '' }, { body: '\t' }]) {
    const corpo = { user_id: UUID, title: 'Titulo', body: 'Mensagem', ...parcial };
    assertEquals(pushNotificationPayloadSchema.safeParse(corpo).success, false, JSON.stringify(parcial));
  }
});

Deno.test('pushNotificationPayloadSchema recusa user_id que nao e uuid', () => {
  for (const id of ['', 'abc', 'or 1=1', `${UUID} `]) {
    assertEquals(
      pushNotificationPayloadSchema.safeParse({ user_id: id, title: 'T', body: 'M' }).success,
      false,
      `deveria recusar: ${JSON.stringify(id)}`,
    );
  }
});

Deno.test('pushNotificationPayloadSchema recusa texto e data acima do teto', () => {
  assertEquals(pushNotificationPayloadSchema.safeParse({ title: 'a'.repeat(121), body: 'M' }).success, false);
  assertEquals(pushNotificationPayloadSchema.safeParse({ title: 'T', body: 'a'.repeat(501) }).success, false);
  assertEquals(pushNotificationPayloadSchema.safeParse({ title: 'T', body: 'M', icon: 'i'.repeat(501) }).success, false);
  const grande = { campo: 'x'.repeat(3000) };
  assertEquals(pushNotificationPayloadSchema.safeParse({ title: 'T', body: 'M', data: grande }).success, false);
});

Deno.test('pushNotificationPayloadSchema tira espaco das pontas e descarta campo desconhecido', () => {
  const r = pushNotificationPayloadSchema.safeParse({ title: '  Aviso  ', body: '  Texto  ', admin: true });
  assertEquals(r.success, true);
  if (r.success) {
    assertEquals(r.data.title, 'Aviso');
    assertEquals(r.data.body, 'Texto');
    assertEquals('admin' in r.data, false);
  }
});

// AT.103: `parseOrError` passou a viver em `validation.ts` (o antigo
// `_shared/validate.ts` deixou de existir); estes testes travam o contrato de
// resposta das duas versoes: a v2 (422 + code/message/fields), que e o padrao,
// e a v1 (400 + `{error, details}`), que segue atendida para quem a pedir.
const CORS = { 'Access-Control-Allow-Origin': '*' };

function corpo(json: string, versao?: '1' | '2'): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (versao) headers['x-contract-version'] = versao;
  return new Request('https://exemplo.test/fn', { method: 'POST', headers, body: json });
}

Deno.test('parseOrError devolve os dados quando o corpo e valido', async () => {
  const parsed = await parseOrError(updateOperatorSchema, corpo(JSON.stringify({ operator_id: UUID, full_name: 'Ana' })), { corsHeaders: CORS });
  assertEquals(parsed.response, null);
  assertEquals(parsed.data?.operator_id, UUID);
});

Deno.test('parseOrError responde 422 no formato unico quando o corpo e invalido', async () => {
  const parsed = await parseOrError(updateOperatorSchema, corpo(JSON.stringify({ operator_id: 'nao-e-uuid' })), { corsHeaders: CORS, requestId: 'req-1' });
  assertEquals(parsed.data, null);
  assertEquals(parsed.response?.status, 422);
  const body = await parsed.response!.json();
  assertEquals(body.ok, false);
  assertEquals(body.error.code, 'VALIDATION_FAILED');
  const campos = (body.error.fields as Array<{ field: string; code: string }>);
  // `operator_id` veio fora do formato e `full_name` nem veio: os dois saem
  // nomeados, com o code de cada um.
  assertEquals(campos.find((c) => c.field === 'operator_id')?.code, 'invalid_format');
  assertEquals(campos.find((c) => c.field === 'full_name')?.code, 'required');
  assertEquals(body.meta.requestId, 'req-1');
  assertEquals(parsed.response?.headers.get('x-request-id'), 'req-1');
});

Deno.test('parseOrError ainda responde a v1 com details e requestId para quem a pede', async () => {
  const parsed = await parseOrError(updateOperatorSchema, corpo(JSON.stringify({ operator_id: 'nao-e-uuid' }), '1'), { corsHeaders: CORS, requestId: 'req-1' });
  assertEquals(parsed.data, null);
  assertEquals(parsed.response?.status, 400);
  const body = await parsed.response!.json();
  assertEquals(body.error, 'Validation failed');
  assertEquals(body.requestId, 'req-1');
  // RFC 9745: a v1 sai marcada como a caminho da saida.
  assertEquals(parsed.response?.headers.get('Deprecation'), 'true');
});

Deno.test('parseOrError responde 400 quando o JSON e malformado, nas duas versoes', async () => {
  // Corpo que nem e JSON nao e falha de validacao de campo: continua 400 (e
  // nao 422) mesmo na v2, so que no envelope dela.
  const v2 = await parseOrError(updateOperatorSchema, corpo('{quebrado'), { corsHeaders: CORS });
  assertEquals(v2.response?.status, 400);
  assertEquals((await v2.response!.json()).error.code, 'INVALID_JSON');

  const v1 = await parseOrError(updateOperatorSchema, corpo('{quebrado', '1'), { corsHeaders: CORS });
  assertEquals(v1.response?.status, 400);
  assertEquals((await v1.response!.json()).error, 'Invalid JSON payload');
});

Deno.test('parseOrError aceita objeto ja parseado', async () => {
  const parsed = await parseOrError(updateOperatorSchema, { operator_id: UUID, full_name: 'Ana' }, { corsHeaders: CORS });
  assertEquals(parsed.response, null);
  assertEquals(parsed.data?.operator_id, UUID);
});

// A.17.46 — antes, create-operator so checava "campo vazio": objeto no lugar do
// email virava "[object Object]" na regex e numero no lugar da senha passava
// pelo `password.length >= 8` porque `undefined >= 8` e false (ia adiante).

const OPERADOR = {
  email: 'maria@promobrindes.com.br',
  password: 'SenhaForte1',
  full_name: 'Maria Souza',
};

Deno.test('createOperatorSchema aceita o corpo que a tela de criacao envia', () => {
  const r = createOperatorSchema.safeParse({ ...OPERADOR, phone: '(11) 99999-0000' });
  assertEquals(r.success, true);
});

Deno.test('createOperatorSchema recusa tipos que nao sejam string', () => {
  for (const corpo of [
    { ...OPERADOR, email: { toString: () => 'x@y.z' } },
    { ...OPERADOR, email: ['maria@promobrindes.com.br'] },
    { ...OPERADOR, password: 12345678 },
    { ...OPERADOR, password: null },
    { ...OPERADOR, full_name: 42 },
    { ...OPERADOR, phone: 11999990000 },
  ]) {
    assertEquals(createOperatorSchema.safeParse(corpo).success, false, JSON.stringify(corpo));
  }
});

Deno.test('createOperatorSchema aplica a politica de senha do app', () => {
  for (const senha of ['Abc123', 'abcdefg1', 'ABCDEFG1', 'Abcdefgh', 'a'.repeat(73)]) {
    assertEquals(createOperatorSchema.safeParse({ ...OPERADOR, password: senha }).success, false, senha);
  }
  const ok = createOperatorSchema.safeParse({ ...OPERADOR, password: 'Abcdefg1' });
  assertEquals(ok.success, true);
});

Deno.test('createOperatorSchema recusa email e nome fora do formato', () => {
  for (const corpo of [
    { ...OPERADOR, email: 'maria' },
    { ...OPERADOR, email: 'maria@' },
    { ...OPERADOR, email: `${'a'.repeat(250)}@x.com` },
    { ...OPERADOR, full_name: '   ' },
    { ...OPERADOR, full_name: 'a'.repeat(121) },
  ]) {
    assertEquals(createOperatorSchema.safeParse(corpo).success, false, JSON.stringify(corpo).slice(0, 60));
  }
});
