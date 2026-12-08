/**
 * Job triggers gate (etapas 252 e 253) — verifica, contra o Supabase real e
 * com a mesma conta de operador E2E do `rls-regression.mjs`, duas regras que
 * vivem só no banco e até agora não tinham teste de comportamento:
 *
 * 1. Etapa 252 (achado BD-01): `tr_audit_job_status` grava o histórico em
 *    `job_status_history` a cada mudança de status. A migration
 *    20261121110000 corrigiu a função, que antes usava colunas inexistentes e
 *    abortava QUALQUER update de `public.jobs` com 42703. Se outra migration
 *    redefinir a função com o nome errado, o fluxo central quebra sem ninguém
 *    notar — este gate muda o status de uma OS de teste e exige sucesso **e**
 *    a linha correspondente em `job_status_history`.
 *
 * 2. Etapa 253 (achado RN-04): `trg_validate_job_delete_allowed` recusa
 *    excluir OS com produção registrada (ERRCODE 'FG001') e libera OS em
 *    fila. O gate tenta as duas coisas. A tentativa recusada é o próprio
 *    teste negativo; a OS em fila é apagada no fim.
 *
 * Dados de teste: a OS nasce com prefixo `E2E-` em `order_number`, `quantity: 0`
 * e `produced_quantity: 0`, então (a) não entra em nenhum painel de produção,
 * (b) a tentativa de exclusão é recusada pelo gatilho, não por outra regra, e
 * (c) o `finally` apaga tudo — inclusive `job_status_history` da OS, que a
 * migration mantém sem FK em cascata. Se o processo morrer no meio, a linha
 * fica com o prefixo `E2E-` e pode ser localizada pela consulta impressa no erro.
 *
 * Requer os mesmos secrets do `rls-regression.mjs`: VITE_SUPABASE_URL,
 * VITE_SUPABASE_PUBLISHABLE_KEY, E2E_OPERATOR_EMAIL, E2E_OPERATOR_PASSWORD.
 *
 * Não usa a conta de um operador real (o plano proíbe): a conta E2E já é a
 * credencial dedicada dos segredos do CI.
 */
import { createClient } from '@supabase/supabase-js';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { signInWithRetry } from './rls-regression.mjs';

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`\n# Job triggers: variável obrigatória ausente: ${name}`);
    process.exit(1);
  }
  return value;
}

const supabase = createClient(
  requireEnv('VITE_SUPABASE_URL'),
  requireEnv('VITE_SUPABASE_PUBLISHABLE_KEY'),
  { auth: { persistSession: false, autoRefreshToken: false } },
);

// Prefixo único por execução: várias PRs rodam este gate ao mesmo tempo contra
// o mesmo banco, e um `E2E-` fixo faria uma execução apagar a OS da outra.
const SUFIXO = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
const ORDEM_FILA = `E2E-FILA-${SUFIXO}`;
const ORDEM_PRODUCAO = `E2E-PROD-${SUFIXO}`;

const criadas = [];

async function criarJob(orderNumber, extra = {}) {
  // As colunas obrigatórias são as mesmas de NewJobPage.tsx:198 — mantê-las
  // aqui é o que permite o insert passar pela RLS de operador.
  const { data, error } = await supabase
    .from('jobs')
    .insert({
      order_number: orderNumber,
      client: 'E2E Gate',
      product: 'Teste de gatilho',
      quantity: 0,
      status: 'queue',
      priority: 'low',
      ...extra,
    })
    .select('id, status, produced_quantity')
    .single();

  if (error) throw new Error(`não consegui criar a OS de teste ${orderNumber}: ${error.code} ${error.message}`);
  criadas.push(data.id);
  return data;
}

async function conferirMudancaDeStatus(job) {
  const destino = 'in_progress';
  const { error } = await supabase.from('jobs').update({ status: destino }).eq('id', job.id);

  // 42703 = coluna inexistente na função do gatilho (a regressão da etapa 004).
  // Qualquer outro erro também reprova: o UPDATE de status precisa funcionar.
  if (error) {
    throw new Error(
      `UPDATE de status falhou (${error.code} ${error.message}). ` +
        'Se o código for 42703, a função do gatilho voltou a usar coluna inexistente (achado BD-01).',
    );
  }

  // O gatilho devolve histórico: sem a linha, o update passou mas o operador
  // perde a trilha de status no detalhe da OS.
  const { data: historico, error: erroHistorico } = await supabase
    .from('job_status_history')
    .select('id, previous_status, new_status')
    .eq('job_id', job.id);

  if (erroHistorico) throw new Error(`não consegui ler job_status_history: ${erroHistorico.message}`);

  const registro = (historico ?? []).find(
    (linha) => linha.previous_status === job.status && linha.new_status === destino,
  );
  if (!registro) {
    throw new Error(
      `o status mudou para "${destino}" mas tr_audit_job_status não gravou a linha em job_status_history ` +
        `(linhas encontradas: ${JSON.stringify(historico ?? [])}).`,
    );
  }
}

async function exigirRecusa(job) {
  const { error } = await supabase.from('jobs').delete().eq('id', job.id);

  if (!error) {
    throw new Error(
      `o banco deixou excluir a OS ${ORDEM_PRODUCAO}, que tem produção registrada — ` +
        'trg_validate_job_delete_allowed sumiu ou foi redefinido.',
    );
  }
  if (error.code !== 'FG001') {
    throw new Error(
      `esperava a recusa do gatilho (FG001) ao excluir OS com produção, recebi "${error.code}": ${error.message}. ` +
        'Código diferente indica que a recusa veio de outra regra, não da que este gate protege.',
    );
  }
}

async function exigirExclusao(job) {
  const { error } = await supabase.from('jobs').delete().eq('id', job.id);

  if (error) {
    throw new Error(
      `o banco recusou excluir uma OS em fila sem produção (${error.code} ${error.message}) — ` +
        'a regra da etapa 253 está bloqueando o caminho legítimo de exclusão.',
    );
  }
  // Apagada com sucesso: sai da lista para o `finally` não procurar de novo.
  const indice = criadas.indexOf(job.id);
  if (indice >= 0) criadas.splice(indice, 1);
}

async function limpar() {
  for (const id of criadas) {
    await supabase.from('job_status_history').delete().eq('job_id', id);
    await supabase.from('jobs').delete().eq('id', id);
  }
}

async function main() {
  const auth = await signInWithRetry(() =>
    supabase.auth.signInWithPassword({
      email: process.env.E2E_OPERATOR_EMAIL,
      password: process.env.E2E_OPERATOR_PASSWORD,
    }),
  );
  if (!auth) process.exit(1);

  try {
    // 252: mudança de status precisa passar e deixar trilha.
    const emFila = await criarJob(ORDEM_FILA);
    await conferirMudancaDeStatus(emFila);
    console.log('OK etapa 252: UPDATE de status da OS passou e tr_audit_job_status gravou job_status_history.');

    // 253a: OS com produção registrada não pode ser excluída.
    const comProducao = await criarJob(ORDEM_PRODUCAO, { produced_quantity: 10 });
    await exigirRecusa(comProducao);
    console.log('OK etapa 253: exclusão de OS com produção registrada recusada com FG001.');

    // 253b: OS em fila e sem produção pode ser excluída.
    const novaEmFila = await criarJob(`E2E-LIVRE-${SUFIXO}`);
    await exigirExclusao(novaEmFila);
    console.log('OK etapa 253: exclusão de OS em fila sem produção aceita.');
  } finally {
    await limpar();
    // scope 'local': encerra só esta sessão; 'global' derrubaria a conta E2E
    // usada em paralelo pelo job e2e e por outras PRs.
    await supabase.auth.signOut({ scope: 'local' });
  }
}

const isDirect = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (isDirect) {
  main().catch(async (err) => {
    console.error('\n# Job triggers: FALHOU', err?.message ?? err);
    if (criadas.length) {
      console.error(`# Limpeza parcial pode ter sobrado; procure por order_number LIKE 'E2E-%-${SUFIXO}' em public.jobs.`);
    }
    process.exit(1);
  });
}