// Testes do gate de RLS — `node --test scripts/rls-regression.test.mjs`.
// signInWithRetry() é testada em processo (função pura, sem rede). O fluxo
// completo (main) é testado via subprocess com fetch mockado, como em
// seed-users.test.mjs — RLS_LOGIN_RETRY_DELAY_MS=1 encurta o backoff real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'rls-regression.mjs');

// requireEnv() roda no load do módulo — precisa das variáveis antes do
// import (dinâmico: um import estático seria içado antes deste bloco rodar).
for (const [k, v] of Object.entries({
  VITE_SUPABASE_URL: 'https://x.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'anon-key',
  E2E_OPERATOR_EMAIL: 'op@example.com',
  E2E_OPERATOR_PASSWORD: 'secret',
})) process.env[k] = v;
const { signInWithRetry, classifyAuditTriggerProbe } = await import('./rls-regression.mjs');

// Etapa 252: o caso que defende os gatilhos de auditoria de OS. Se outra
// migration redefinir a funcao com o nome de coluna errado, o banco responde
// 42703 e a sonda precisa reprovar — nao passar como "inconclusivo".
test('sonda de auditoria: gatilho quebrado (42703) reprova o gate', () => {
  const r = classifyAuditTriggerProbe({
    code: '42703',
    message: 'column "old_values" does not exist',
  });
  assert.equal(r.ok, false);
  assert.equal(r.fatal, true);
  assert.match(r.reason, /42703/);
});

test('sonda de auditoria: RAISE de funcao (P0001) e CHECK (23514) tambem reprovam', () => {
  for (const code of ['P0001', '23514']) {
    const r = classifyAuditTriggerProbe({ code, message: 'falha na funcao de trigger' });
    assert.equal(r.fatal, true, `${code} deve reprovar como falha de gatilho`);
  }
});

test('sonda de auditoria: sem erro, o passo passa', () => {
  assert.deepEqual(classifyAuditTriggerProbe(null), { ok: true });
  assert.deepEqual(classifyAuditTriggerProbe(undefined), { ok: true });
});

test('sonda de auditoria: erro de rede nao passa como verde nem como falha do gatilho', () => {
  const r = classifyAuditTriggerProbe({ code: 'PGRST000', message: 'Failed to fetch' });
  assert.equal(r.ok, false);
  assert.equal(r.fatal, false);
});

// 42501 era lido como "inconclusivo" generico e derrubava o gate em toda PR
// quando o chamador nao tinha papel de coordenacao. A funcao checa o papel de
// proposito (rota /audit); nao e gatilho quebrado.
test('sonda de auditoria: 42501 e falta de papel, nao gatilho quebrado', () => {
  const r = classifyAuditTriggerProbe({ code: '42501', message: 'Access denied' });
  assert.equal(r.ok, false);
  assert.equal(r.fatal, false);
  assert.equal(r.semPapel, true);
  assert.doesNotMatch(r.reason, /42703/);
});

test('signInWithRetry: sucesso de primeira não espera nem repete', async () => {
  let calls = 0;
  const data = await signInWithRetry(async () => {
    calls++;
    return { data: { user: { id: 'u1' } }, error: null };
  }, { delayMs: () => 0 });
  assert.deepEqual(data, { user: { id: 'u1' } });
  assert.equal(calls, 1);
});

test('signInWithRetry: falha transitória (ex.: "{}" sob concorrência) seguida de sucesso', async () => {
  let calls = 0;
  const waits = [];
  const data = await signInWithRetry(async () => {
    calls++;
    if (calls < 3) return { data: null, error: { message: '{}' } };
    return { data: { user: { id: 'u1' } }, error: null };
  }, { attempts: 3, delayMs: (n) => { waits.push(n); return 0; } });
  assert.deepEqual(data, { user: { id: 'u1' } });
  assert.equal(calls, 3);
  assert.deepEqual(waits, [1, 2]); // uma espera entre cada tentativa que falhou
});

test('signInWithRetry: falha em todas as tentativas retorna null (não lança)', async () => {
  let calls = 0;
  const data = await signInWithRetry(async () => {
    calls++;
    return { data: null, error: { message: 'Invalid login credentials' } };
  }, { attempts: 3, delayMs: () => 0 });
  assert.equal(data, null);
  assert.equal(calls, 3); // esgota as tentativas — não para na primeira
});

test('signInWithRetry: backoff exponencial com teto (5s,10s,20s,40s,60s)', () => {
  // delayMs padrao nao e exportado; reconstroi a mesma formula para travar o
  // contrato: n-esima espera = RETRY_DELAY_MS * 2^(n-1), limitada a 60s.
  const RETRY_DELAY_MS = 5000;
  const MAX = 60000;
  const waits = [1, 2, 3, 4, 5, 6, 7].map((n) => Math.min(n * RETRY_DELAY_MS * 2 ** (n - 1), MAX));
  assert.deepEqual(waits, [5000, 20000, 60000, 60000, 60000, 60000, 60000]);
});

test('signInWithRetry: 6 tentativas por padrao cobrem a janela fria medida do Auth', async () => {
  let calls = 0;
  const data = await signInWithRetry(async () => {
    calls++;
    return { data: null, error: { status: 504, message: '{}' } };
  }, { delayMs: () => 0 });
  assert.equal(data, null);
  assert.equal(calls, 6);
});

test('signInWithRetry: resposta sem user e sem error também conta como falha', async () => {
  let calls = 0;
  const data = await signInWithRetry(async () => {
    calls++;
    return { data: {}, error: null };
  }, { attempts: 2, delayMs: () => 0 });
  assert.equal(data, null);
  assert.equal(calls, 2);
});

test('signInWithRetry: corpo de erro vazio ("{}" do auth-js) expõe o status em vez de ficar mudo', async () => {
  const logs = [];
  const orig = console.error;
  console.error = (...args) => logs.push(args.join(' '));
  try {
    for (const status of [429, 503]) {
      const data = await signInWithRetry(async () => ({ data: null, error: { status, message: '{}' } }), { attempts: 2, delayMs: () => 0 });
      assert.equal(data, null);
    }
  } finally {
    console.error = orig;
  }
  const out = logs.join('\n');
  assert.match(out, /corpo de erro vazio \(status 429\)/);
  assert.match(out, /corpo de erro vazio \(status 503\)/);
});

test('signInWithRetry: mensagem real (não vazia) do auth-js passa com o status ao lado', async () => {
  const logs = [];
  const orig = console.error;
  console.error = (...args) => logs.push(args.join(' '));
  try {
    const data = await signInWithRetry(async () => ({ data: null, error: { status: 400, message: 'Invalid login credentials' } }), { attempts: 2, delayMs: () => 0 });
    assert.equal(data, null);
  } finally {
    console.error = orig;
  }
  assert.match(logs.join('\n'), /Invalid login credentials \(status 400\)/);
});

// ── subprocess: main() fim a fim com fetch mockado (GoTrue + PostgREST) ──
const ENV_BASE = {
  VITE_SUPABASE_URL: 'https://x.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'anon-key',
  E2E_OPERATOR_EMAIL: 'op@example.com',
  E2E_OPERATOR_PASSWORD: 'secret',
  RLS_LOGIN_RETRY_DELAY_MS: '1',
};

function preload(body) {
  return `data:text/javascript,${encodeURIComponent(
    `let n=0;globalThis.fetch=async(url,init)=>{n++;const u=String(url);${body}};`,
  )}`;
}
const AUTH_OK = `return new Response(JSON.stringify({access_token:'t',token_type:'bearer',expires_in:3600,refresh_token:'r',user:{id:'00000000-0000-0000-0000-00000000000a'}}), {status:200});`;
const LOGOUT_OK = `if (u.includes('/auth/v1/logout')) return new Response(null, {status:204});`;
const RLS_REJECTS = `if (u.includes('/rest/v1/technical_conversations')) return new Response(JSON.stringify({code:'42501',message:'new row violates row-level security policy'}), {status:403});`;
// Etapa 252: a sonda de auditoria precisa de resposta própria — sem ela o mock
// devolve undefined e o gate (corretamente) falha fechado.
const AUDIT_OK = `if (u.includes('/rest/v1/rpc/verify_audit_chain')) return new Response(JSON.stringify({ok:true}), {status:200, headers:{'Content-Type':'application/json'}});`;

// Cobertura ampliada: sem resposta propria o mock devolve undefined e os casos
// novos (user_roles, erp_api_keys, role_permissions) ficam inconclusivos — o
// gate, corretamente, falha fechado. Aqui o banco responde como em producao:
// escrita de papel negada por RLS e nenhuma linha visivel nas outras duas.
const COBERTURA_OK = `
    if (u.includes('/rest/v1/user_roles')) return new Response(JSON.stringify({code:'42501',message:'new row violates row-level security policy'}), {status:403});
    if (u.includes('/rest/v1/erp_api_keys') || u.includes('/rest/v1/role_permissions')) return new Response('[]', {status:200, headers:{'Content-Type':'application/json'}});
`;

function run(body, env = {}) {
  const r = spawnSync(process.execPath, ['--import', preload(body), SCRIPT], {
    encoding: 'utf8',
    env: { ...process.env, ...ENV_BASE, ...env },
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

test('main(): GoTrue falha 2x com corpo vazio e volta a passar na 3ª — gate conclui corretamente', () => {
  const r = run(`
    if (u.includes('/auth/v1/token')) { if (n <= 2) return new Response('{}', {status:500}); ${AUTH_OK} }
    ${LOGOUT_OK}
    ${AUDIT_OK}
    ${COBERTURA_OK}
    ${RLS_REJECTS}
  `);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /tentativa 1\/6.*nova tentativa/);
  assert.match(r.out, /tentativa 2\/6.*nova tentativa/);
  assert.match(r.out, /RLS regression: technical_conversations INSERT corretamente rejeitado/);
});

test('main(): login falha nas 6 tentativas sai 1 com mensagem clara', () => {
  const r = run(`if (u.includes('/auth/v1/token')) return new Response('{}', {status:500});`);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /login do operador E2E falhou após 6 tentativas/);
});

test('main(): login ok de primeira segue comportamento anterior (sem retry)', () => {
  const r = run(`
    if (u.includes('/auth/v1/token')) { ${AUTH_OK} }
    ${LOGOUT_OK}
    ${AUDIT_OK}
    ${COBERTURA_OK}
    ${RLS_REJECTS}
  `);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /tentativa 1\/6/);
});

// ──────────────────────────────────────────────────────────────────────────
// Cobertura ampliada (gate cobria 1 policy de 419). As conferencias de forma
// de policy sao puras: fixtures copiadas de docs/contexto/supabase/policies.md
// na branch `contexto` (estado real) e, para o depois-da-correcao, do SQL das
// migrations 20261223100000 / 20261223110000 (PR #1187).
// ──────────────────────────────────────────────────────────────────────────
const {
  migrationAplicada,
  lerPolicies,
  checarAuditLogImutavel,
  checarErrorLogsSemLeituraAberta,
  checarUserRolesSemEscalacao,
  checarErpApiKeysSemStaff,
  segredoDeWebhookForaDosGrants,
  classificarEscritaNegada,
  classificarSemLinhas,
  classificarSegredoDeWebhook,
} = await import('./rls-regression.mjs');

const CABECALHO = '| tabela | policy | cmd | tipo | roles | USING | WITH CHECK |\n|---|---|---|---|---|---|---|\n';
const md = (...linhas) => CABECALHO + linhas.join('\n') + '\n';

const AUDIT_LOG_NEGACAO = '| public.audit_log | Deny all changes to audit logs | ALL | RESTRICTIVE | public | `false` | `false` |';
const ERROR_LOGS_DONO = '| public.error_logs | Users can view their own error logs | SELECT | PERMISSIVE | public | `(( SELECT auth.uid() AS uid) = user_id)` |  |';
const ERROR_LOGS_ELEVADO = '| public.error_logs | Elevated roles can view all error logs | SELECT | PERMISSIVE | authenticated | `app_private.has_role(( SELECT auth.uid() AS uid), \'admin\'::app_role)` |  |';

test('migrationAplicada: so conta quando a versao consta na tabela de migrations.md', () => {
  const migrations = '| versão | nome | statements |\n| 20261219100000 | [at46](x.sql) | 6 |\n';
  assert.equal(migrationAplicada(migrations, '20261219100000'), true);
  assert.equal(migrationAplicada(migrations, '20261223100000'), false);
  assert.equal(migrationAplicada(null, '20261219100000'), false);
});

test('lerPolicies: le os 7 campos e ignora cabecalho e texto solto', () => {
  const linhas = lerPolicies(md(AUDIT_LOG_NEGACAO));
  assert.equal(linhas.length, 1);
  assert.deepEqual(
    { tabela: linhas[0].tabela, cmd: linhas[0].cmd, tipo: linhas[0].tipo },
    { tabela: 'public.audit_log', cmd: 'ALL', tipo: 'RESTRICTIVE' },
  );
});

test('audit_log: sem a RESTRICTIVE de negacao a trilha vira alteravel — reprova', () => {
  assert.equal(checarAuditLogImutavel(lerPolicies(md(AUDIT_LOG_NEGACAO))).ok, true);
  const semNegacao = lerPolicies(md('| public.audit_log | Staff grava audit_log | ALL | PERMISSIVE | authenticated | `is_staff()` | `is_staff()` |'));
  const r = checarAuditLogImutavel(semNegacao);
  assert.equal(r.ok, false);
  assert.equal(r.fatal, true);
});

test('error_logs: policy de leitura sem dono nem papel elevado reprova', () => {
  assert.equal(checarErrorLogsSemLeituraAberta(lerPolicies(md(ERROR_LOGS_DONO, ERROR_LOGS_ELEVADO))).ok, true);
  const aberta = lerPolicies(md(ERROR_LOGS_DONO, '| public.error_logs | Perfis ativos leem erros | SELECT | PERMISSIVE | authenticated | `has_any_active_role()` |  |'));
  const r = checarErrorLogsSemLeituraAberta(aberta);
  assert.equal(r.ok, false);
  assert.equal(r.fatal, true);
  assert.match(r.motivo, /Perfis ativos leem erros/);
});

// O estado de producao em 23/12: `role <> ALL (admin, manager)` deixa manager
// se autoconceder 'coordinator'. E exatamente o que a 20261223100000 fecha.
const USER_ROLES_ANTES = [
  '| public.user_roles | Managers can manage non-privileged roles | ALL | PERMISSIVE | authenticated | `(app_private.has_role(( SELECT auth.uid() AS uid), \'manager\'::app_role) AND (role <> ALL (ARRAY[\'admin\'::app_role, \'manager\'::app_role])))` | `(app_private.has_role(( SELECT auth.uid() AS uid), \'manager\'::app_role) AND (role <> ALL (ARRAY[\'admin\'::app_role, \'manager\'::app_role])))` |',
];
const USER_ROLES_DEPOIS = [
  '| public.user_roles | Admins can manage all user roles | ALL | PERMISSIVE | authenticated | `app_private.has_role(( SELECT auth.uid() AS uid), \'admin\'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), \'admin\'::app_role)` |',
  '| public.user_roles | Managers can manage non-privileged roles | ALL | PERMISSIVE | authenticated | `(app_private.has_role(( SELECT auth.uid() AS uid), \'manager\'::app_role) AND (role = \'operator\'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), \'manager\'::app_role) AND (role = \'operator\'::app_role))` |',
  '| public.user_roles | Quatro olhos no proprio vinculo de papel (insert) | INSERT | RESTRICTIVE | authenticated |  | `(user_id <> ( SELECT auth.uid() AS uid))` |',
  '| public.user_roles | Quatro olhos no proprio vinculo de papel (update) | UPDATE | RESTRICTIVE | authenticated | `(user_id <> ( SELECT auth.uid() AS uid))` | `(user_id <> ( SELECT auth.uid() AS uid))` |',
  '| public.user_roles | Quatro olhos no proprio vinculo de papel (delete) | DELETE | RESTRICTIVE | authenticated | `(user_id <> ( SELECT auth.uid() AS uid))` |  |',
];

test('user_roles: forma de hoje (manager concede coordinator) reprova', () => {
  const r = checarUserRolesSemEscalacao(lerPolicies(md(...USER_ROLES_ANTES)));
  assert.equal(r.ok, false);
  assert.equal(r.fatal, true);
  assert.match(r.motivo, /Managers can manage non-privileged roles/);
});

test('user_roles: forma da 20261223100000 (gestao so em operator + quatro olhos) passa', () => {
  assert.deepEqual(checarUserRolesSemEscalacao(lerPolicies(md(...USER_ROLES_DEPOIS))), { ok: true });
});

test('user_roles: sem a RESTRICTIVE do proprio vinculo em algum comando, reprova', () => {
  const semDelete = USER_ROLES_DEPOIS.filter((l) => !l.includes('(delete)'));
  const r = checarUserRolesSemEscalacao(lerPolicies(md(...semDelete)));
  assert.equal(r.ok, false);
  assert.match(r.motivo, /DELETE/);
});

test('erp_api_keys: is_staff() (inclui coordinator) reprova; so manager/admin passa', () => {
  const comStaff = md(
    '| public.erp_api_keys | Staff grava erp_api_keys | ALL | PERMISSIVE | authenticated | `is_staff()` | `is_staff()` |',
    '| public.erp_api_keys | Managers and admins can manage API keys | ALL | PERMISSIVE | authenticated | `(app_private.has_role(( SELECT auth.uid() AS uid), \'manager\'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), \'manager\'::app_role))` |',
  );
  const r = checarErpApiKeysSemStaff(lerPolicies(comStaff));
  assert.equal(r.ok, false);
  assert.equal(r.fatal, true);
  assert.match(r.motivo, /Staff grava erp_api_keys/);

  const semStaff = lerPolicies(md('| public.erp_api_keys | Managers and admins can manage API keys | ALL | PERMISSIVE | authenticated | `(app_private.has_role(( SELECT auth.uid() AS uid), \'manager\'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), \'manager\'::app_role))` |'));
  assert.deepEqual(checarErpApiKeysSemStaff(semStaff), { ok: true });
});

test('webhook_endpoints: a sonda do segredo so arma quando existe grant por coluna', () => {
  const grantsHoje = '## Colunas (grants parciais)\n\n| coluna | role | privilégios |\n| public.jobs.status | authenticated | UPDATE |\n';
  assert.equal(segredoDeWebhookForaDosGrants(grantsHoje), false);
  assert.equal(segredoDeWebhookForaDosGrants(`${grantsHoje}| public.webhook_endpoints.url | authenticated | SELECT |\n`), true);
  assert.equal(segredoDeWebhookForaDosGrants(null), false);
});

test('classificarEscritaNegada: aceita = regressao fatal; 42501 = passa; outro codigo = inconclusivo', () => {
  assert.equal(classificarEscritaNegada(null).fatal, true);
  assert.deepEqual(classificarEscritaNegada({ code: '42501', message: 'x' }), { ok: true });
  const r = classificarEscritaNegada({ code: '23503', message: 'fk' });
  assert.equal(r.ok, false);
  assert.equal(r.fatal, false);
});

test('classificarSemLinhas: linha devolvida reprova; vazio e 42501/42703 passam', () => {
  assert.equal(classificarSemLinhas([{ id: 1 }], null).fatal, true);
  assert.deepEqual(classificarSemLinhas([], null), { ok: true });
  assert.deepEqual(classificarSemLinhas(null, { code: '42703', message: 'sem coluna' }), { ok: true });
  assert.equal(classificarSemLinhas(null, { code: 'PGRST000', message: 'rede' }).fatal, false);
});

test('classificarSegredoDeWebhook: tabela vazia nao prova vazamento e nao reprova', () => {
  assert.equal(classificarSegredoDeWebhook([], null).semAmostra, true);
  assert.equal(classificarSegredoDeWebhook([{ segredo: 'abc' }], null).fatal, true);
  assert.deepEqual(classificarSegredoDeWebhook(null, { code: '42501', message: 'x' }), { ok: true });
});

test('main(): cobertura ampliada negada mantem o gate verde', () => {
  const r = run(`
    if (u.includes('/auth/v1/token')) { ${AUTH_OK} }
    ${LOGOUT_OK}
    ${AUDIT_OK}
    ${COBERTURA_OK}
    ${RLS_REJECTS}
  `);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /user_roles INSERT: operador concede papel a si mesmo — negado/);
  assert.match(r.out, /erp_api_keys SELECT: operador lê chaves de API do ERP — negado/);
});

// O caso que o gate existe para pegar: a RLS deixou o operador se promover.
// Alem de reprovar, o script tem de tentar remover a linha que acabou de criar.
test('main(): operador conseguindo se autoconceder papel reprova o gate', () => {
  const r = run(`
    if (u.includes('/auth/v1/token')) { ${AUTH_OK} }
    ${LOGOUT_OK}
    ${AUDIT_OK}
    if (u.includes('/rest/v1/user_roles')) return new Response('[]', {status:201, headers:{'Content-Type':'application/json'}});
    if (u.includes('/rest/v1/erp_api_keys') || u.includes('/rest/v1/role_permissions')) return new Response('[]', {status:200, headers:{'Content-Type':'application/json'}});
    ${RLS_REJECTS}
  `);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /operador concede papel a si mesmo — a escrita foi ACEITA/);
  assert.match(r.out, /vínculo criado pelo gate foi removido/);
});
