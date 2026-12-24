/**
 * RLS regression gate — verifica, contra o Supabase de produção, que a
 * policy de INSERT de `technical_conversations` ainda rejeita um operador
 * tentando criar uma conversa em nome de outro usuário, e (ver
 * `rodarCobertura()`) que as tabelas de autorização, de segredo e a trilha de
 * auditoria continuam fora do alcance de quem não tem papel para elas.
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
 * Por que "usar a conta de outro" só é testado aqui, e não nas demais tabelas?
 * Para provar isso num INSERT a tabela não pode ter FK em user_id (senão 23503
 * mascararia o 42501) — só `technical_conversations` atende; e SELECT-leak/
 * UPDATE de outro usuário dependeriam de o FOREIGN_USER_ID ter linhas, o que
 * nenhuma migration garante ("0 linhas" passaria mesmo com a policy removida).
 * As outras tabelas sensíveis entram por outro ângulo, em `rodarCobertura()`
 * mais abaixo: negação do próprio operador (que não depende de fixture) e
 * conferência da forma da policy no estado real do banco.
 */
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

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

// ──────────────────────────────────────────────────────────────────────────
// Cobertura ampliada: até aqui o gate cobria 1 policy de 419. Os casos abaixo
// cobrem as tabelas de autorização (`user_roles`, `role_permissions`), as de
// segredo (`erp_api_keys`, `webhook_endpoints`) e a trilha (`audit_log`,
// `error_logs`).
//
// Duas camadas, por um motivo prático: com a conta E2E_OPERATOR só dá para
// provar negação DO OPERADOR. "coordinator não lê erp_api_keys" e "manager não
// concede papel privilegiado" exigiriam logar como coordinator/manager e, antes
// de a correção chegar em produção, a tentativa SERIA ACEITA — o gate
// executaria em produção a escalação de privilégio que existe para denunciar.
// Esses viram conferência da forma da policy, lida do estado real do banco
// (`docs/contexto/supabase/` na branch `contexto`, regerado a cada 30 min), que
// não escreve nada.
//
// A cobrança só começa depois que a migration chega em produção (= consta em
// migrations.md). Sem isso o gate ficaria vermelho exatamente enquanto a
// correção espera merge, impedindo o merge que a corrige — mesmo padrão de
// src/test/execSqlSemAuthenticated.test.ts.
const RAIZ = fileURLToPath(new URL('..', import.meta.url));

// PR #1187. Enquanto não constarem em migrations.md, as conferências que
// dependem delas ficam PULADAS (e dizem por quê).
const MIGRATION_USER_ROLES = '20261223100000'; // user_roles_sem_escalacao_de_privilegio
const MIGRATION_ERP_API_KEYS = '20261223110000'; // erp_api_keys_so_manager_admin

// O checkout do CI é raso e de uma branch só: `git show origin/contexto:...`
// falha até alguém buscar a branch. Uma tentativa de fetch raso resolve; sem
// rede/credencial o leitor devolve null e as conferências viram NÃO VERIFICADO
// — nunca verde.
let contextoBuscado = false;
export function lerDaBranchContexto(caminho, exec = execFileSync) {
  const mostrar = () => exec('git', ['show', `origin/contexto:${caminho}`], {
    cwd: RAIZ,
    encoding: 'utf-8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 15000,
  });
  try {
    return mostrar();
  } catch {
    if (contextoBuscado) return null;
    contextoBuscado = true;
    try {
      exec('git', ['fetch', '--depth=1', 'origin', 'contexto'], { cwd: RAIZ, stdio: 'ignore', timeout: 60000 });
    } catch {
      return null;
    }
  }
  try {
    return mostrar();
  } catch {
    return null;
  }
}

export function migrationAplicada(migrations, versao) {
  return Boolean(migrations) && migrations.includes(`| ${versao} |`);
}

/** Linhas de policies.md. Nenhum predicado tem `|`, então o split é seguro. */
export function lerPolicies(markdown) {
  const linhas = [];
  for (const linha of (markdown ?? '').split('\n')) {
    if (!linha.startsWith('| public.')) continue;
    const campos = linha.split('|').map((c) => c.trim());
    if (campos.length < 8) continue;
    const [, tabela, policy, cmd, tipo, roles, using, withCheck] = campos;
    linhas.push({ tabela, policy, cmd, tipo, roles, using, withCheck });
  }
  return linhas;
}

const predicado = (p) => `${p.using ?? ''} ${p.withCheck ?? ''}`;

/** A RESTRICTIVE de negação é o que impede alterar/apagar a trilha pela API. */
export function checarAuditLogImutavel(policies) {
  const negacao = policies.find((p) => p.tabela === 'public.audit_log'
    && p.tipo === 'RESTRICTIVE' && p.cmd === 'ALL'
    && p.using.replace(/`/g, '') === 'false' && p.withCheck.replace(/`/g, '') === 'false');
  if (negacao) return { ok: true };
  return {
    ok: false,
    fatal: true,
    motivo: 'sumiu a policy RESTRICTIVE ALL de audit_log com USING false e WITH CHECK false — a trilha volta a ser alterável e apagável pela API',
  };
}

/** error_logs: leitura só do próprio dono ou de papel elevado. */
export function checarErrorLogsSemLeituraAberta(policies) {
  const leitura = policies.filter((p) => p.tabela === 'public.error_logs'
    && p.tipo === 'PERMISSIVE' && (p.cmd === 'SELECT' || p.cmd === 'ALL'));
  if (leitura.length === 0) {
    return { ok: false, fatal: false, motivo: 'nenhuma policy de leitura em error_logs — policies.md mudou de forma?' };
  }
  const abertas = leitura.filter((p) => !/auth\.uid\(\)/.test(p.using) && !/has_role\(/.test(p.using));
  if (abertas.length > 0) {
    return {
      ok: false,
      fatal: true,
      motivo: `policy de leitura de error_logs sem dono nem papel elevado: ${abertas.map((p) => p.policy).join(', ')}`,
    };
  }
  return { ok: true };
}

/** user_roles: quatro olhos no próprio vínculo + gestão limitada a 'operator'. */
export function checarUserRolesSemEscalacao(policies) {
  const daTabela = policies.filter((p) => p.tabela === 'public.user_roles');
  if (daTabela.length === 0) {
    return { ok: false, fatal: false, motivo: 'nenhuma policy de user_roles em policies.md — formato mudou?' };
  }
  const largas = daTabela.filter((p) => p.tipo === 'PERMISSIVE'
    && ['ALL', 'INSERT', 'UPDATE'].includes(p.cmd)
    && /'(manager|coordinator)'::app_role/.test(predicado(p))
    && !/role = 'operator'::app_role/.test(predicado(p)));
  if (largas.length > 0) {
    return {
      ok: false,
      fatal: true,
      motivo: `policy de escrita em user_roles deixa manager/coordinator gravar papel diferente de 'operator': ${largas.map((p) => p.policy).join(', ')}`,
    };
  }
  const semQuatroOlhos = ['INSERT', 'UPDATE', 'DELETE'].filter((cmd) => !daTabela.some(
    (p) => p.tipo === 'RESTRICTIVE' && p.cmd === cmd
      && /user_id <>/.test(predicado(p)) && /auth\.uid\(\)/.test(predicado(p))));
  if (semQuatroOlhos.length > 0) {
    return {
      ok: false,
      fatal: true,
      motivo: `sem RESTRICTIVE de "próprio vínculo" em user_roles para: ${semQuatroOlhos.join(', ')}`,
    };
  }
  return { ok: true };
}

/** is_staff() inclui coordinator — chave que roda com service_role não passa por ele. */
export function checarErpApiKeysSemStaff(policies) {
  const daTabela = policies.filter((p) => p.tabela === 'public.erp_api_keys' && p.tipo === 'PERMISSIVE');
  if (daTabela.length === 0) {
    return { ok: false, fatal: false, motivo: 'nenhuma policy de erp_api_keys em policies.md — formato mudou?' };
  }
  const comStaff = daTabela.filter((p) => /is_staff\(\)/.test(predicado(p)));
  if (comStaff.length > 0) {
    return {
      ok: false,
      fatal: true,
      motivo: `policy de erp_api_keys ainda passa por is_staff() (inclui coordinator): ${comStaff.map((p) => p.policy).join(', ')}`,
    };
  }
  return { ok: true };
}

/**
 * O comentário da coluna promete uma view com `secret_hint` que não existe
 * (o banco tem 0 views): hoje `segredo` sai por
 * `GET /rest/v1/webhook_endpoints?select=segredo` para qualquer perfil ativo.
 * A sonda só passa a cobrar quando houver grant por coluna em produção.
 */
export function segredoDeWebhookForaDosGrants(grants) {
  return Boolean(grants) && /\|\s*public\.webhook_endpoints\.\w+\s*\|/.test(grants);
}

/** Escrita que a RLS tem de recusar com 42501. Aceita = regressão. */
export function classificarEscritaNegada(error) {
  if (!error) return { ok: false, fatal: true, motivo: 'a escrita foi ACEITA' };
  if (error.code === '42501') return { ok: true };
  return { ok: false, fatal: false, motivo: `esperava 42501, recebi ${error.code ?? 'sem código'}: ${error.message}` };
}

/** Leitura/alteração que não pode devolver linha. 42501/42703 (sem grant na coluna) também passam. */
export function classificarSemLinhas(data, error) {
  if (error) {
    if (error.code === '42501' || error.code === '42703') return { ok: true };
    return { ok: false, fatal: false, motivo: `erro inesperado ${error.code ?? 'sem código'}: ${error.message}` };
  }
  const n = data?.length ?? 0;
  if (n > 0) return { ok: false, fatal: true, motivo: `devolveu ${n} linha(s)` };
  return { ok: true };
}

/** Tabela vazia não prova vazamento — e não pode reprovar o gate por isso. */
export function classificarSegredoDeWebhook(data, error) {
  if (error) {
    if (error.code === '42501' || error.code === '42703') return { ok: true };
    return { ok: false, fatal: false, motivo: `erro inesperado ${error.code ?? 'sem código'}: ${error.message}` };
  }
  if ((data?.length ?? 0) === 0) return { ok: true, semAmostra: true };
  return { ok: false, fatal: true, motivo: 'select=segredo devolveu a chave de assinatura HMAC para um operador' };
}

/**
 * Roda os casos com a sessão do operador JÁ autenticada (antes do signOut) e
 * devolve um veredito por caso. Nenhum deles escreve: as negadas são atômicas,
 * o UPDATE de role_permissions grava o mesmo valor de volta e o resto é leitura.
 */
async function rodarCobertura(supabase, operadorId) {
  const casos = [];
  const anotar = (nome, tabela, operacao, veredito) => { casos.push({ nome, tabela, operacao, ...veredito }); };

  // user_roles: ninguém altera o próprio vínculo de papel. Hoje a RESTRICTIVE
  // de AAL2 já barra qualquer sessão de senha; o caso prova a negação de ponta
  // a ponta, que é o que um merge pode quebrar.
  const { error: erroPapel } = await supabase.from('user_roles')
    .insert({ user_id: operadorId, role: 'coordinator' });
  anotar('operador concede papel a si mesmo', 'user_roles', 'INSERT', classificarEscritaNegada(erroPapel));
  if (!erroPapel) {
    // A linha ENTROU em produção: o gate acabou de executar a escalação que
    // denuncia. Desfaz na hora — e reprova de qualquer jeito.
    const { error: erroLimpeza } = await supabase.from('user_roles').delete()
      .eq('user_id', operadorId).eq('role', 'coordinator');
    console.error(erroLimpeza
      ? `# ATENÇÃO: o vínculo criado pelo gate NÃO foi removido (${erroLimpeza.code}): apague user_roles(user_id=${operadorId}, role=coordinator) à mão.`
      : '# O vínculo criado pelo gate foi removido.');
  }

  // erp_api_keys: a chave cunhada aqui roda com service_role no erp-api.
  const { data: chaves, error: erroChaves } = await supabase.from('erp_api_keys').select('id').limit(1);
  anotar('operador lê chaves de API do ERP', 'erp_api_keys', 'SELECT', classificarSemLinhas(chaves, erroChaves));

  // role_permissions: UPDATE é de coordinator/admin. Grava o MESMO valor de
  // volta — se a RLS tiver regredido o gate denuncia sem alterar nada.
  const { data: permissoes } = await supabase.from('role_permissions').select('id, is_granted').limit(1);
  if (permissoes?.length) {
    const alvo = permissoes[0];
    const { data: alteradas, error: erroPerm } = await supabase.from('role_permissions')
      .update({ is_granted: alvo.is_granted }).eq('id', alvo.id).select('id');
    anotar('operador altera permissão de papel', 'role_permissions', 'UPDATE', classificarSemLinhas(alteradas, erroPerm));
  } else {
    console.log('# role_permissions: sem linha visível para mirar — caso não executado.');
  }

  const grants = lerDaBranchContexto('docs/contexto/supabase/grants.md');
  if (grants === null) {
    console.log('# webhook_endpoints: NÃO VERIFICADO — branch `contexto` inacessível para ler grants.md.');
  } else if (!segredoDeWebhookForaDosGrants(grants)) {
    console.log('# webhook_endpoints: caso PULADO — `segredo` ainda não tem grant por coluna em produção (grants.md, seção "Colunas (grants parciais)"). Cobrar antes da correção travaria toda PR.');
  } else {
    const { data: segredos, error: erroSegredo } = await supabase.from('webhook_endpoints').select('segredo').limit(1);
    const veredito = classificarSegredoDeWebhook(segredos, erroSegredo);
    if (veredito.semAmostra) console.log('# webhook_endpoints: nenhum endpoint cadastrado — nada a vazar nesta execução.');
    anotar('operador lê o segredo HMAC', 'webhook_endpoints', 'SELECT', veredito);
  }

  const policiesMd = lerDaBranchContexto('docs/contexto/supabase/policies.md');
  const migrationsMd = lerDaBranchContexto('docs/contexto/supabase/migrations.md');
  if (policiesMd === null || migrationsMd === null) {
    console.log('# Conferência de policies: NÃO VERIFICADO — branch `contexto` inacessível (git show origin/contexto:docs/contexto/supabase/...).');
    return casos;
  }
  const policies = lerPolicies(policiesMd);
  anotar('audit_log continua imutável pela API', 'audit_log', 'POLICY', checarAuditLogImutavel(policies));
  anotar('error_logs sem leitura aberta', 'error_logs', 'POLICY', checarErrorLogsSemLeituraAberta(policies));
  for (const [versao, nome, tabela, checar] of [
    [MIGRATION_USER_ROLES, 'gestão de papel não concede papel privilegiado', 'user_roles', () => checarUserRolesSemEscalacao(policies)],
    [MIGRATION_ERP_API_KEYS, 'coordinator fora de erp_api_keys', 'erp_api_keys', () => checarErpApiKeysSemStaff(policies)],
  ]) {
    if (!migrationAplicada(migrationsMd, versao)) {
      console.log(`# ${tabela}: caso PULADO — a migration ${versao} ainda não consta em migrations.md (não aplicada). Passa a cobrar sozinho quando ela chegar em produção.`);
      continue;
    }
    anotar(nome, tabela, 'POLICY', checar());
  }
  return casos;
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

  const { error: insertError } = await supabase.from('technical_conversations').insert({
    user_id: foreignUserId,
  });

  // Os casos ampliados precisam da sessão do operador ainda viva.
  const cobertura = await rodarCobertura(supabase, authData.user.id);

  // scope 'local': encerra só esta sessão. O default ('global') derruba TODAS as sessões
  // da conta, que é a mesma do job e2e e de runs paralelos de outras PRs.
  await supabase.auth.signOut({ scope: 'local' });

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

  for (const caso of cobertura) {
    const etiqueta = `${caso.tabela} ${caso.operacao}: ${caso.nome}`;
    if (caso.ok) {
      console.log(`✅ ${etiqueta} — negado.`);
    } else {
      console.error(`\n# ${caso.fatal ? '❌' : '⚠️'} ${etiqueta} — ${caso.motivo}`);
    }
    await recordResult({
      testName: caso.nome,
      tableName: caso.tabela,
      role: 'authenticated',
      operation: caso.operacao,
      passed: caso.ok,
      errorMessage: caso.ok ? null : caso.motivo,
    });
  }

  if (cobertura.some((caso) => !caso.ok)) {
    console.error('\n# ❌ Cobertura de RLS: caso(s) acima reprovados ou inconclusivos — o gate falha fechado.');
    process.exit(1);
  }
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

