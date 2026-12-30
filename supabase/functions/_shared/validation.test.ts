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
// resposta 400 que todos os clientes consomem.
const CORS = { 'Access-Control-Allow-Origin': '*' };

function corpo(json: string): Request {
  return new Request('https://exemplo.test/fn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: json,
  });
}

Deno.test('parseOrError devolve os dados quando o corpo e valido', async () => {
  const parsed = await parseOrError(updateOperatorSchema, corpo(JSON.stringify({ operator_id: UUID, full_name: 'Ana' })), { corsHeaders: CORS });
  assertEquals(parsed.response, null);
  assertEquals(parsed.data?.operator_id, UUID);
});

Deno.test('parseOrError responde 400 com details e requestId quando o corpo e invalido', async () => {
  const parsed = await parseOrError(updateOperatorSchema, corpo(JSON.stringify({ operator_id: 'nao-e-uuid' })), { corsHeaders: CORS, requestId: 'req-1' });
  assertEquals(parsed.data, null);
  assertEquals(parsed.response?.status, 400);
  const body = await parsed.response!.json();
  assertEquals(body.error, 'Validation failed');
  assertEquals(body.requestId, 'req-1');
  assertEquals(parsed.response?.headers.get('x-request-id'), 'req-1');
});

Deno.test('parseOrError responde 400 quando o JSON e malformado', async () => {
  const parsed = await parseOrError(updateOperatorSchema, corpo('{quebrado'), { corsHeaders: CORS });
  assertEquals(parsed.response?.status, 400);
  const body = await parsed.response!.json();
  assertEquals(body.error, 'Invalid JSON payload');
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
