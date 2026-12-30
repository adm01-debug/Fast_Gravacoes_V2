#!/usr/bin/env node
/**
 * Etapa 138 (INF-01) - o site espera o backend antes de ir ao ar.
 *
 * O site (Vercel) e o backend (migrations + funcoes) subiam por caminhos
 * independentes a partir do mesmo `push` na main. Resultado: um merge que
 * precisa de coluna nova podia publicar a interface ANTES da migration, e a
 * tela quebrava para quem estivesse usando.
 *
 * Este script e o `ignoreCommand` do `vercel.json`: o Vercel o chama antes de
 * construir e a saida 0 significa "pode publicar", saida 1 "ainda nao".
 * Acompanha a execucao de `deploy.yml` do mesmo commit e so libera quando ela
 * termina com sucesso. Enquanto a execucao nao existir, espera: o deploy.yml e
 * encadeado na CI e so nasce quando o Quality Gate termina. Se o repositorio
 * nao for o esperado, libera - o site nao pode ficar travado por falta de
 * informacao.
 *
 * Regras de seguranca:
 *  - so vale para producao (main); preview de PR nunca espera;
 *  - tem teto de tempo (`VERCEL_WAIT_TIMEOUT_MS`, padrao 20 min): estourou,
 *    libera o build para nao travar o site indefinidamente;
 *  - falha de API (rede, token ausente) libera o build e avisa no log.
 */
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const WORKFLOW = 'deploy.yml';
const INTERVALO_MS = 15_000;

function log(...args) {
  console.log('[aguardar-backend]', ...args);
}

/** Le uma variavel do ambiente. */
function env(nome) {
  return process.env[nome] || '';
}

/**
 * Decisao pura: deve o build de producao esperar o backend?
 * Devolve { esperar, motivo }.
 */
export function decidir({
  branch,
  sha,
  temRepo = true,
  temToken = true,
  habilitado = true,
} = {}) {
  if (!habilitado) return { esperar: false, motivo: 'espera desligada (AGUARDAR_BACKEND=off)' };
  if (!branch) return { esperar: false, motivo: 'sem VERCEL_GIT_COMMIT_REF (nao e build do Git)' };
  if (branch !== 'main') return { esperar: false, motivo: `branch ${branch} (so producao espera)` };
  if (!sha) return { esperar: false, motivo: 'sem VERCEL_GIT_COMMIT_SHA' };
  if (!temRepo) return { esperar: false, motivo: 'sem VERCEL_GIT_REPO_SLUG' };
  if (!temToken) return { esperar: false, motivo: 'sem token do GitHub (a espera nao cega o site)' };
  return { esperar: true, motivo: `main@${sha.slice(0, 7)}` };
}

/** Traduz o status/conclusao de uma execucao em decisao de publicacao. */
export function interpretar(execucao) {
  // Com o deploy.yml encadeado na CI (`workflow_run`), a execucao so nasce
  // depois que o Quality Gate termina — minutos apos o push que dispara este
  // build. Liberar por "ainda nao existe" publicaria o site antes da migration,
  // que e justamente o que este script evita. Espera; o teto de tempo do main()
  // libera se a execucao nunca aparecer.
  if (!execucao) return { liberar: false, motivo: 'deploy.yml ainda nao comecou para este commit' };
  const { status, conclusion } = execucao;
  if (status !== 'completed') return { liberar: false, motivo: `deploy.yml ${status}` };
  if (conclusion === 'success') return { liberar: true, motivo: 'deploy.yml concluido com sucesso' };
  return { liberar: true, motivo: `deploy.yml terminou como ${conclusion} (o aviso de deploy quebrado cuida do resto)` };
}

async function consultarExecucao({ repo, token, sha }) {
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${WORKFLOW}/runs?head_sha=${sha}&per_page=1`;
  const resp = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!resp.ok) throw new Error(`GitHub API ${resp.status}`);
  const dados = await resp.json();
  return dados.workflow_runs?.[0] || null;
}

async function main() {
  const decisao = decidir({
    branch: env('VERCEL_GIT_COMMIT_REF'),
    sha: env('VERCEL_GIT_COMMIT_SHA'),
    temRepo: Boolean(env('VERCEL_GIT_REPO_OWNER') && env('VERCEL_GIT_REPO_SLUG')),
    temToken: Boolean(env('GITHUB_TOKEN_ESPERA') || env('GITHUB_TOKEN')),
    habilitado: env('AGUARDAR_BACKEND') !== 'off',
  });

  if (!decisao.esperar) {
    log('publica agora:', decisao.motivo);
    return 0;
  }

  const repo = `${env('VERCEL_GIT_REPO_OWNER')}/${env('VERCEL_GIT_REPO_SLUG')}`;
  const token = env('GITHUB_TOKEN_ESPERA') || env('GITHUB_TOKEN');
  const sha = env('VERCEL_GIT_COMMIT_SHA');
  const timeoutMs = Number(env('VERCEL_WAIT_TIMEOUT_MS')) || 20 * 60 * 1000;
  const inicio = Date.now();

  log(`esperando deploy.yml de ${decisao.motivo}`);

  for (;;) {
    let execucao;
    try {
      execucao = await consultarExecucao({ repo, token, sha });
    } catch (erro) {
      log('nao consegui consultar o GitHub, publicando:', erro.message);
      return 0;
    }

    const veredito = interpretar(execucao);
    if (veredito.liberar) {
      log('publica agora:', veredito.motivo);
      return 0;
    }

    if (Date.now() - inicio > timeoutMs) {
      log(`estourou ${Math.round(timeoutMs / 60000)} min esperando; publicando para nao travar o site (${veredito.motivo})`);
      return 0;
    }

    log(`${veredito.motivo}; nova consulta em ${INTERVALO_MS / 1000}s`);
    await new Promise((r) => setTimeout(r, INTERVALO_MS));
  }
}

const executadoDireto = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (executadoDireto) {
  main().then((codigo) => process.exit(codigo));
}