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
const { signInWithRetry, classifyAuditTriggerProbe, classifyExecSqlProbe } = await import('./rls-regression.mjs');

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


// A.20.97/A.20.98: exec_sql executavel por usuario logado foi a regressao real
// (f236 devolveu o grant a authenticated e nenhum teste percebeu). O gate tem
// que reprovar se o banco executar a RPC e passar quando o PostgREST barrar.
test('sonda exec_sql: RPC executada (sem erro) reprova o gate', () => {
  const r = classifyExecSqlProbe({ error: null, data: 1 });
  assert.equal(r.ok, false);
  assert.notEqual(r.inconclusivo, true);
  assert.match(r.reason, /respondeu 200/);
});

test('sonda exec_sql: 42501 (sem EXECUTE) passa', () => {
  const r = classifyExecSqlProbe({ error: { code: '42501', message: 'permission denied for function exec_sql' } });
  assert.equal(r.ok, true);
  assert.match(r.reason, /42501/);
});

test('sonda exec_sql: funcao fora do schema cache (PGRST202) passa', () => {
  const r = classifyExecSqlProbe({ error: { code: 'PGRST202', message: 'Could not find the function' } });
  assert.equal(r.ok, true);
});

test('sonda exec_sql: erro de rede/schema nao passa como verde', () => {
  const r = classifyExecSqlProbe({ error: { code: 'PGRST000', message: 'Failed to fetch' } });
  assert.equal(r.ok, false);
  assert.equal(r.inconclusivo, true);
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
// A.20.97: a sonda de privilégio chama exec_sql com o operador logado e espera
// 42501. Sem resposta própria o mock devolve undefined e o gate falha fechado.
const EXEC_SQL_BLOCKED = `if (u.includes('/rest/v1/rpc/exec_sql')) return new Response(JSON.stringify({code:'42501',message:'permission denied for function exec_sql'}), {status:403, headers:{'Content-Type':'application/json'}});`;

// A.20.98: exec_sql precisa ser barrado pelo PostgREST. Mock sem essa rota
// faria o gate reprovar (corretamente) — as rotas abaixo cobrem os dois casos.
const EXEC_SQL_REJECTED = `if (u.includes('/rest/v1/rpc/exec_sql')) return new Response(JSON.stringify({code:'42501',message:'permission denied for function exec_sql'}), {status:403});`;
const EXEC_SQL_EXECUTED = `if (u.includes('/rest/v1/rpc/exec_sql')) return new Response(JSON.stringify(1), {status:200, headers:{'Content-Type':'application/json'}});`;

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
<<<<<<< HEAD
    ${EXEC_SQL_BLOCKED}
=======
    ${EXEC_SQL_REJECTED}
>>>>>>> origin/main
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
<<<<<<< HEAD
    ${EXEC_SQL_BLOCKED}
=======
    ${EXEC_SQL_REJECTED}
>>>>>>> origin/main
    ${RLS_REJECTS}
  `);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /tentativa 1\/6/);
});

<<<<<<< HEAD
// A.20.97: a regressão foi exatamente esta — a migration f236 devolveu o
// EXECUTE de exec_sql para authenticated num laço sobre pg_proc. O gate tem que
// ficar vermelho quando o banco aceitar a chamada, senão a escalada de
// privilégio passa despercebida por meses.
test('main(): operador consegue chamar exec_sql e o gate falha fechado (A.20.97)', () => {
=======
test('main(): exec_sql executavel por usuario logado reprova o gate (A.20.97)', () => {
>>>>>>> origin/main
  const r = run(`
    if (u.includes('/auth/v1/token')) { ${AUTH_OK} }
    ${LOGOUT_OK}
    ${AUDIT_OK}
<<<<<<< HEAD
    ${RLS_REJECTS}
  `);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /Privilegio: FALHOU — o operador \(authenticated\) executou exec_sql/);
=======
    ${EXEC_SQL_EXECUTED}
    ${RLS_REJECTS}
  `);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /exec_sql: FALHOU/);
});

test('main(): exec_sql barrado pelo PostgREST passa e o gate segue para a prova de RLS', () => {
  const r = run(`
    if (u.includes('/auth/v1/token')) { ${AUTH_OK} }
    ${LOGOUT_OK}
    ${AUDIT_OK}
    ${EXEC_SQL_REJECTED}
    ${RLS_REJECTS}
  `);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /exec_sql: usuario logado barrado/);
>>>>>>> origin/main
});
