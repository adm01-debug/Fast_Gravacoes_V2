/**
 * RLS regression gate — verifica, contra o Supabase de produção, que a
 * policy de INSERT de `technical_conversations` ainda rejeita um operador
 * tentando criar uma conversa em nome de outro usuário.
 *
 * Nota de fixture: a tabela original era `packaging_waste`, mas ela foi
 * dropada na consolidação de tabelas mortas
 * (supabase/migrations/20261001150000_drop_dead_tables_and_functions.sql).
 * `technical_conversations` tem a mesma forma de policy
 * (`WITH CHECK (auth.uid() = user_id)`, migration
 * 20251213121106) e, ao contrário de `qr_scan_history`, `user_id` não tem
 * FK extra — a rejeição vem da RLS (42501), não de constraint.
 *
 * Por que isto e não `test_rls_policies()` (função já existente no banco)?
 * Essa função só chama `has_table_privilege(role, table, op)` — checa GRANT
 * de tabela do role Postgres, não a policy em si, e nem usa o parâmetro
 * `p_test_user_id`. No Supabase o role `authenticated` tem GRANT amplo por
 * padrão, então ela retorna `true` independente da RLS estar correta ou não
 * — não pega a regressão que corrigimos em
 * supabase/migrations/20260924174928_fix_packaging_waste_insert_check.sql
 * (`with_check = true` deixava qualquer autenticado inserir em nome de
 * qualquer usuário). Este script testa a policy de verdade: loga como
 * um operador real (via supabase-js, o mesmo caminho que o app usa) e tenta
 * a operação que deveria ser negada.
 *
 * Por que só teste negativo (sem inserir uma linha "válida" pra comparar)?
 * `technical_conversations` tem DELETE por dono, mas a linha criada aqui
 * pertenceria a FOREIGN_USER_ID — a conta do operador não poderia removê-la.
 * Uma tentativa negada não escreve nada (INSERT + RLS é atômico), então este
 * gate roda em todo push/PR sem deixar lixo.
 *
 * Requer, como secrets de CI: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY,
 * E2E_OPERATOR_EMAIL, E2E_OPERATOR_PASSWORD (mesmas credenciais já usadas
 * pelo teste de negação de acesso em tests/e2e/auth.spec.ts).
 *
 * O UUID do "usuário estrangeiro" pode ser sobrescrito por env
 * RLS_FOREIGN_USER_ID (útil se a conta for recriada); o default abaixo é o da
 * conta admin mais antiga do banco canônico.
 *
 * Por que não há um segundo teste negativo determinístico sem escrever lixo?
 * Um teste negativo tem que provar que a RLS bloqueia "usar a conta de
 * outro" — para isso: (a) INSERT precisa de uma tabela sem FK em user_id
 * (senão 23503 mascararia o 42501) — só technical_conversations atende hoje;
 * (b) SELECT-leak e UPDATE de outro usuário dependem de o FOREIGN_USER_ID ter
 * linhas nas tabelas, o que nenhuma migration garante (resultado seria
 * falso-positivo: "0 linhas" p'assar mesmo com a policy removida).
 * Adicionar um segundo teste só seria correto com fixture real → escreveria
 * linha em produção, o que o gate evita por design.
 */
import { createClient } from '@supabase/supabase-js';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Conta admin mais antiga do banco canônico (uoujzvpecohinketylud), obtida
// via consulta direta em 24/09/2026. Não é segredo — é só um UUID opaco, tão
// sensível quanto qualquer FK já visível via policies de leitura existentes.
// Serve apenas como "usuário estrangeiro real" pra distinguir rejeição por
// RLS (42501) de rejeição por FK inexistente (23503) — ver comentário acima.
// Pode ser sobrescrito por RLS_FOREIGN_USER_ID (obs.: segue numérico/hex para
// não masquerar 23503 como 42501 em caso de typo).
const FOREIGN_USER_ID_DEFAULT = '82a51685-324b-4db1-9b27-a96590bf267a';

const FOREIGN_USER_ID = process.env.RLS_FOREIGN_USER_ID || FOREIGN_USER_ID_DEFAULT;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function assertValidUuid(value) {
  const trimmed = value.trim();
  if (!UUID_RE.test(trimmed)) {
    console.error(`\n# RLS regression: RLS_FOREIGN_USER_ID (ou default) não é um UUID válido: "${value}"`);
    console.error('# A regressão só é detectável se o user_id estrangeiro for real — UUID inválido quebraria o gate.');
    process.exit(1);
  }
  // Supabase normaliza UUIDs para minúsculas; comparar case-sensitive com
  // uppercase enganaria a proteção de "não usar a própria conta".
  return trimmed.toLowerCase();
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`\n# RLS regression: variável obrigatória ausente: ${name}`);
    process.exit(1);
  }
  return value;
}

// Erros de trigger/constraint do Postgres. 42703 = coluna inexistente, P0001 =
// RAISE de funcao, 23514 = CHECK, 42501 = RLS. Para a etapa 252 o que importa e
// 42703: era o erro exato dos gatilhos de auditoria de OS (old_values/
// new_values no lugar de old_data/new_data) e o que o banco devolve se a
// funcao voltar a apontar para coluna inexistente.
const ERROS_DE_TRIGGER = new Set(['42703', 'P0001', '23514']);

/**
 * Interpreta o resultado da sonda de gatilho de auditoria de OS (etapa 252).
 *
 * A sonda chama `verify_audit_chain` — RPC ja autorizada ao operador — e o que
 * se checa aqui e o codigo de erro. `null` de codigo com dados = passo.
 * 42703/P0001/23514 = funcao de trigger quebrada: falha com a causa dita.
 * Qualquer outro erro e inconclusivo (rede, schema cache) e nao pode passar
 * como verde: gate vermelho e melhor que gate mentiroso.
 */
export function classifyAuditTriggerProbe(error) {
  if (!error) return { ok: true };
  if (ERROS_DE_TRIGGER.has(error.code)) {
    return { ok: false, fatal: true, reason: `${error.code}: ${error.message}` };
  }
  // 42501 aqui não é gatilho quebrado: `verify_audit_chain` roda como
  // SECURITY DEFINER e checa o papel do chamador (coordinator/manager) contra
  // auth.uid(). Operador não tem o papel, então a função recusa antes de ler
  // qualquer coisa — é o comportamento desenhado, não regressão.
  if (error.code === '42501') {
    return { ok: false, fatal: false, semPapel: true, reason: '42501: o chamador não tem papel de coordenação/gerência' };
  }
  return { ok: false, fatal: false, reason: `codigo ${error.code ?? 'desconhecido'}: ${error.message}` };
}


/**
 * A.20.98 — regressao do grant que ficou aberto por tres meses (A.20.97).
 *
 * public.exec_sql(text) e SECURITY DEFINER e o corpo nao confere papel: o
 * EXECUTE para `authenticated` transformava qualquer conta logada em dono do
 * banco via /rest/v1/rpc/exec_sql. A 20260905120000 revogou, a 20261203170000
 * (f236) devolveu o grant a todas as funcoes de public e nenhum teste percebeu.
 *
 * A prova e o caminho que o atacante usaria: usuario logado de verdade (o
 * proprio token da sessao aqui, sem depender de fixture) chamando a RPC. Se o
 * banco executar, o gate fica vermelho com a causa escrita. Se a chamada
 * falhar por permissao, passa. Qualquer outro desfecho (rede, schema cache,
 * PGRST202 de funcao ausente) e inconclusivo e tambem reprova — gate vermelho
 * e melhor que gate mentiroso.
 *
 * Como distinguir permissao negada de outro erro, sem credencial de banco:
 * a RPC nao depende de tabela nem de parametro valido. Sem EXECUTE o
 * PostgREST barra antes de chamar (42501 / "permission denied"); com EXECUTE
 * o banco executa o SQL e responde normalmente (200). Ou seja: 200 e falha,
 * qualquer erro significa nao-executavel.
 */
export function classifyExecSqlProbe({ error, data } = {}) {
  if (!error) {
    return {
      ok: false,
      reason: 'a RPC executou e respondeu 200, entao o EXECUTE de exec_sql para authenticated esta aberto',
      response: data ?? null,
    };
  }
  // 42501 = falta de EXECUTE (o caminho esperado em Postgres). PGRST202 =
  // funcao nao exposta no schema cache do PostgREST, tambem nao executavel.
  if (error.code === '42501' || error.code === 'PGRST202') {
    return { ok: true, reason: `${error.code}: ${error.message}` };
  }
  return { ok: false, inconclusivo: true, reason: `codigo ${error.code ?? 'desconhecido'}: ${error.message}` };
}

const supabaseUrl = requireEnv('VITE_SUPABASE_URL');
const supabaseKey = requireEnv('VITE_SUPABASE_PUBLISHABLE_KEY');
const operatorEmail = requireEnv('E2E_OPERATOR_EMAIL');
const operatorPassword = requireEnv('E2E_OPERATOR_PASSWORD');

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// CI roda este gate em várias PRs ao mesmo tempo, todas logando com a MESMA
// conta de operador E2E contra o Supabase real — sob concorrência, o login
// já respondeu com falha transitória sem motivo claro. Um retry curto
// absorve isso sem mascarar credencial errada: cada tentativa loga o motivo,
// e só desiste de vez depois de `attempts` tentativas.
const RETRY_DELAY_MS = Number(process.env.RLS_LOGIN_RETRY_DELAY_MS) || 5000; // ms por tentativa; só testes encurtam via env.

// @supabase/auth-js (handleError em lib/fetch.js) monta a mensagem com
// JSON.stringify(corpo) quando a resposta não tem campo error/msg/
// error_description reconhecido — por isso "login falhou: {}" (corpo JSON
// vazio, sem texto nenhum). Isso acontece tanto para um 429 cujo corpo vem
// vazio (bloqueio de rate limit na borda — Kong/gateway, não o GoTrue, que
// sempre inclui error_description) quanto para os status "de rede"
// (502/503/504/520-524/530 — AuthRetryableFetchError), onde o auth-js
// serializa o próprio objeto de resposta, igualmente sem campos. A única
// pista que resta é error.status (AuthApiError/AuthRetryableFetchError
// sempre o define) — expõe ele sempre que a mensagem vier vazia, em vez de
// deixar "{}" nu sem dizer pra qual status.
function describe(error) {
  const msg = error?.message;
  if (msg && msg !== '{}') return error.status ? `${msg} (status ${error.status})` : msg;
  return error?.status ? `corpo de erro vazio (status ${error.status})` : 'sem usuário retornado';
}

// 6 tentativas com backoff exponencial (5s,10s,20s,40s,60s) absorvem a
// janela fria do Auth do Supabase: medido direto contra producao, as 3
// primeiras chamadas de um periodo frio levam 43s/59s/46s e devolvem
// 504/503/504, e a partir da 4a o login responde 400 invalid_credentials
// em 10s (ou seja, o servico voltou). Com 3 tentativas o gate morria antes
// disso. Credencial errada continua falhando na hora, porque responde 400
// (AuthApiError), que nao e status de rede.
const MAX_RETRY_DELAY_MS = Number(process.env.RLS_LOGIN_MAX_RETRY_DELAY_MS) || 60000;

export async function signInWithRetry(signIn, { attempts = 6, delayMs = (n) => Math.min(n * RETRY_DELAY_MS * 2 ** (n - 1), MAX_RETRY_DELAY_MS) } = {}) {
  let last;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const { data, error } = await signIn();
    if (!error && data?.user) return data;
    last = error;
    if (attempt < attempts) {
      const wait = delayMs(attempt);
      console.error(`# RLS regression: login do operador E2E falhou (tentativa ${attempt}/${attempts}): ${describe(error)} — nova tentativa em ${wait / 1000}s`);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  console.error(`\n# RLS regression: login do operador E2E falhou após ${attempts} tentativas: ${describe(last)}`);
  return null;
}

/**
 * Grava o veredito em public.rls_test_results, a tabela que o painel
 * RlsTestResultsPanel (src/features/admin/components/security) le. Ate aqui
 * nenhum codigo gravava nela e o painel aparecia sempre vazio (A.20.125).
 *
 * A policy de INSERT so existe para service_role (a de SELECT libera
 * authenticated), por isso a gravacao usa SUPABASE_SERVICE_ROLE_KEY. Sem esse
 * secret o gate de RLS continua valido - so nao alimenta o painel, e o motivo
 * fica impresso em vez de virar falha silenciosa.
 *
 * Nunca derruba o gate: o veredito ja foi calculado e falhar aqui esconderia
 * justamente a informacao que o painel existe para mostrar.
 */
async function recordResult({ testName, tableName, role, operation, passed, errorMessage }) {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    console.log('# rls_test_results: gravacao pulada (sem SUPABASE_SERVICE_ROLE_KEY) - o painel de testes de RLS nao recebe esta execucao.');
    return;
  }
  try {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await admin.from('rls_test_results').insert({
      test_name: testName,
      table_name: tableName,
      role,
      operation,
      passed,
      error_message: errorMessage ?? null,
    });
    if (error) {
      console.log(`# rls_test_results: nao gravou (${error.code}): ${error.message}`);
    }
  } catch (err) {
    console.log(`# rls_test_results: nao gravou (${describe(err)})`);
  }
}

async function main() {
  const foreignUserId = assertValidUuid(FOREIGN_USER_ID);

  const authData = await signInWithRetry(() => supabase.auth.signInWithPassword({
    email: operatorEmail,
    password: operatorPassword,
  }));

  if (!authData) {
    process.exit(1);
  }

  if (authData.user.id === foreignUserId) {
    console.error('\n# RLS regression: fixture FOREIGN_USER_ID coincide com o próprio operador E2E — atualize RLS_FOREIGN_USER_ID no secret/CI.');
    process.exit(1);
  }

  // Etapa 252: os gatilhos de auditoria de OS gravavam em `old_values`/
  // `new_values` (nomes que nao existem em `audit_log`) e todo UPDATE de
  // status falhava com 42703. A sonda usa `verify_audit_chain`, RPC que o
  // operador ja pode chamar e que le o resultado das funcoes de trigger:
  // se alguma voltar a apontar para coluna inexistente, o banco responde
  // 42703 e este passo fica vermelho na PR — antes de o operador reclamar.
  // O argumento vai explicito: o banco de producao conviveu com DUAS
  // sobrecargas (`verify_audit_chain()` e `verify_audit_chain(integer)`), e o
  // PostgREST respondia PGRST203 ("could not choose the best candidate") sem
  // passar nenhuma delas. Mandar `_limit` escolhe a assinatura com parametro,
  // que e a que recebe o GRANT da migration de correcao dos gatilhos.
  //
  // A funcao e SECURITY DEFINER e exige papel de coordinator/manager (a rota
  // /audit, unico consumidor, tambem e restrita a esses papeis). O operador
  // E2E autentica justamente para provar que a RLS o barra — ele nao serve
  // como chamador desta sonda. Por isso ela roda com
  // `RLS_AUDITOR_EMAIL`/`RLS_AUDITOR_PASSWORD` quando esses secrets existem;
  // sem eles a sonda e declarada como nao executada, nunca como verde.
  const auditorEmail = process.env.RLS_AUDITOR_EMAIL;
  const auditorPassword = process.env.RLS_AUDITOR_PASSWORD;
  let auditProbe = { ok: true, skipped: true };
  if (auditorEmail && auditorPassword) {
    const auditor = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const auditorAuth = await signInWithRetry(() => auditor.auth.signInWithPassword({
      email: auditorEmail,
      password: auditorPassword,
    }));
    if (!auditorAuth) {
      console.error('\n# RLS regression: inconclusivo — o auditor configurado em RLS_AUDITOR_EMAIL não autenticou.');
      process.exit(1);
    }
    const { error: auditProbeError } = await auditor.rpc('verify_audit_chain', { _limit: 1000 });
    auditProbe = classifyAuditTriggerProbe(auditProbeError);
    await auditor.auth.signOut({ scope: 'local' });
  }
  if (!auditProbe.ok) {
    if (auditProbe.fatal) {
      console.error(`\n# ❌ Auditoria de OS: FALHOU — funcao de trigger quebrada (${auditProbe.reason}).`);
      console.error('# Foi assim que o fluxo central quebrou: gatilho de `jobs.status` gravando em coluna inexistente. Veja supabase/migrations/20261121110000_fix_audit_triggers_old_values.sql.');
      await supabase.auth.signOut({ scope: 'local' });
      process.exit(1);
    }
    console.error(`\n# RLS regression: inconclusivo na sonda de auditoria (${auditProbe.reason}).`);
    console.error('# Erro de rede ou de schema cache nao prova que os gatilhos estao bons; o gate falha fechado.');
    await supabase.auth.signOut({ scope: 'local' });
    process.exit(1);
  }
  if (auditProbe.skipped) {
    console.log('# Auditoria de OS: sonda nao executada (sem RLS_AUDITOR_EMAIL/RLS_AUDITOR_PASSWORD nos secrets). A RLS de technical_conversations segue verificada abaixo.');
  } else {
    console.log('✅ Auditoria de OS: verify_audit_chain respondeu sem erro de gatilho.');
  }

<<<<<<< HEAD
  // A.20.97: `exec_sql` é o helper do Supabase-MCP — SQL arbitrário com
  // SECURITY DEFINER (owner postgres). Se `authenticated` puder chamá-lo via
  // PostgREST, RLS e RBAC do sistema inteiro deixam de valer para qualquer
  // usuário logado. Já aconteceu uma vez: a migration
  // 20261203170000_f236_revogar_anon_funcoes_privilegiadas.sql concede EXECUTE
  // a `authenticated` num laço sobre pg_proc, sem lista de exceções, e devolveu
  // o privilégio que 20260905120000_revoke_exec_sql_public_access.sql havia
  // tirado. Esta sonda falha fechado: se o banco permitir a chamada, o gate
  // fica vermelho antes de alguém explorar. Esperado: 42501 (sem privilégio).
  // Qualquer outro erro (PGRST202: função ausente) também serve — nos dois
  // casos o operador não executou SQL.
  const { error: execSqlError } = await supabase.rpc('exec_sql', { sql: 'select 1' });
  const execSqlBlocked = Boolean(execSqlError)
    && (execSqlError.code === '42501' || execSqlError.code === 'PGRST202');
  if (!execSqlBlocked) {
    console.error('\n# ❌ Privilegio: FALHOU — o operador (authenticated) executou exec_sql via PostgREST.');
    console.error('# exec_sql roda SQL livre como owner (SECURITY DEFINER) e anula RLS/RBAC. Veja supabase/migrations/20261223210000_a2097_exec_sql_sem_authenticated.sql.');
    await supabase.auth.signOut({ scope: 'local' });
    process.exit(1);
  }
  console.log('✅ Privilegio: exec_sql nao e executavel por authenticated.');
=======
  // A.20.97/A.20.98: antes da prova de RLS, prova que o usuario logado NAO
  // consegue executar SQL arbitrario. Roda enquanto a sessao ainda esta aberta
  // (o signOut logo abaixo e o que encerra).
  const execSqlProbe = classifyExecSqlProbe(
    await supabase.rpc('exec_sql', { query: 'select 1' }),
  );
>>>>>>> origin/main

  const { error: insertError } = await supabase.from('technical_conversations').insert({
    user_id: foreignUserId,
  });

  // scope 'local': encerra só esta sessão. O default ('global') derruba TODAS as sessões
  // da conta, que é a mesma do job e2e e de runs paralelos de outras PRs.
  await supabase.auth.signOut({ scope: 'local' });

  if (!execSqlProbe.ok) {
    if (execSqlProbe.inconclusivo) {
      console.error(`\n# RLS regression: inconclusivo na sonda de exec_sql (${execSqlProbe.reason}).`);
      console.error('# Erro de rede ou schema cache nao prova que o grant esta fechado; o gate falha fechado.');
    } else {
      console.error(`\n# \u274c exec_sql: FALHOU. ${execSqlProbe.reason}.`);
      console.error('# Qualquer usuario logado volta a rodar SQL arbitrario como dono do banco. Veja supabase/migrations/20261221090000_a2097_exec_sql_sem_usuario_logado.sql.');
    }
    await recordResult({
      testName: 'exec_sql nao executavel por usuario logado',
      tableName: 'exec_sql',
      role: 'authenticated',
      operation: 'RPC',
      passed: false,
      errorMessage: execSqlProbe.reason,
    });
    process.exit(1);
  }
  console.log(`\u2705 exec_sql: usuario logado barrado antes de executar SQL (${execSqlProbe.reason}).`);

  if (!insertError) {
    console.error('\n# ❌ RLS regression: FALHOU — operador conseguiu inserir technical_conversations em nome de outro usuário.');
    console.error('# A policy "Users can create their own conversations" (technical_conversations, INSERT) não está mais restringindo user_id.');
    await recordResult({
      testName: 'technical_conversations insert em nome de outro usuario',
      tableName: 'technical_conversations',
      role: 'authenticated',
      operation: 'INSERT',
      passed: false,
      errorMessage: 'INSERT aceito: a policy deixou de restringir user_id',
    });
    process.exit(1);
  }

  if (insertError.code !== '42501') {
    console.error(`\n# RLS regression: inconclusivo — esperava rejeição por RLS (42501), recebi "${insertError.code}": ${insertError.message}`);
    console.error('# 23503 (FK violation) não se aplica aqui: user_id não tem FK — códigos diferentes de 42501 indicam outra falha (policy removida, schema cache, rede).');
    process.exit(1);
  }

  console.log('✅ RLS regression: technical_conversations INSERT corretamente rejeitado para user_id de outro usuário (42501).');

  await recordResult({
    testName: 'technical_conversations insert em nome de outro usuario',
    tableName: 'technical_conversations',
    role: 'authenticated',
    operation: 'INSERT',
    passed: true,
    errorMessage: insertError.message,
  });
}

// Só executa quando chamado direto — importar o módulo (p.ex. para testar
// signInWithRetry) não pode disparar um login real de verdade. Mesma
// checagem de scripts/check-any-baseline.mjs (funciona via symlink também).
const isDirect = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (isDirect) {
  main().catch((err) => {
    console.error('\n# RLS regression: erro inesperado', err);
    process.exit(1);
  });
}

