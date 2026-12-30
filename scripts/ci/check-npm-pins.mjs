/**
 * Etapa 299: os imports `npm:` das Edge Functions apontavam para uma versao
 * que o lockfile NAO resolve.
 *
 * Historia: em 27 arquivos de `supabase/functions/` o import era
 * `npm:@supabase/supabase-js@2.119.0`, mas `package.json` declara `^2.120.0`
 * e o `deno.lock` resolve 2.120.0. Localmente o `deno check --frozen` passava
 * porque o cache `~/.cache/deno/npm` ja tinha o tarball 2.119.0; no runner
 * limpo a CI morria com:
 *   Could not find a matching package for 'npm:@supabase/supabase-js@2.119.0'
 *   in the node_modules directory
 * Ou seja: o check era "verde" na maquina de quem ja tinha o pacote antigo.
 *
 * Regra: toda versao EXATA citada em import `npm:` dentro de
 * `supabase/functions/` precisa existir em `deno.lock` (specifiers) E no
 * `node_modules` do lockfile. Se nao existir, a CI vai falhar num runner
 * limpo. Este script pega isso antes, sem precisar de `deno` instalado.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Coleta as pastas .ts/.json sob supabase/functions (sem node_modules). */
export function listarArquivos(dir) {
  const saida = [];
  const pilha = [dir];
  while (pilha.length) {
    const atual = pilha.pop();
    if (atual.includes('node_modules') || atual.includes('/.git/')) continue;
    let itens;
    try {
      itens = readdirSync(atual);
    } catch {
      continue;
    }
    for (const nome of itens) {
      const caminho = join(atual, nome);
      if (statSync(caminho).isDirectory()) pilha.push(caminho);
      else if (/\.(ts|json)$/.test(nome)) saida.push(caminho);
    }
  }
  return saida;
}

/**
 * Extrai de um texto as referencias npm com versao EXATA.
 * Ignora range (^, ~, *, x, >=) porque essas dependem do lockfile por
 * definicao; so a versao cravada pode divergir do que esta instalado.
 */
export function extrairVersoesCravadas(texto) {
  const achados = [];
  const regex = /npm:((?:@[a-z0-9._-]+\/)?[a-z0-9._-]+)@(\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?)/gi;
  let m;
  while ((m = regex.exec(texto)) !== null) achados.push({ pacote: m[1], versao: m[2] });
  return achados;
}

/** Conjunto `pacote@versao` resolvido pelo deno.lock (secao specifiers). */
export function versoesDoLock(lock) {
  const resolvidas = new Set();
  for (const [chave, valor] of Object.entries(lock.specifiers ?? {})) {
    const m = chave.match(/^npm:((?:@[a-z0-9._-]+\/)?[a-z0-9._-]+)@/i);
    if (m) resolvidas.add(`${m[1]}@${valor.split('_')[0]}`);
  }
  return resolvidas;
}

/** Faixa declarada no package.json para cada pacote. */
export function declaradasNoPackage(pkg) {
  const mapa = new Map();
  for (const campo of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    for (const [nome, faixa] of Object.entries(pkg[campo] ?? {})) mapa.set(nome, faixa);
  }
  return mapa;
}

/** Versoes que o lockfile tem tarball+integrity (secao `npm` do v5). */
export function versoesInstalaveis(lock) {
  const instalaveis = new Set();
  for (const chave of Object.keys(lock.npm ?? {})) {
    if (/^@?[a-z0-9._-]+(@[a-z0-9._-]+)?@\d/.test(chave) || chave.startsWith('@')) {
      instalaveis.add(chave.split('_')[0]);
    }
  }
  return instalaveis;
}

export function conferir(arquivos) {
  const lock = JSON.parse(arquivos.lock);
  const pkg = JSON.parse(arquivos.pkg);
  const declaradas = declaradasNoPackage(pkg);
  const noLock = versoesDoLock(lock);
  const instalaveis = versoesInstalaveis(lock);
  const problemas = [];
  const vistos = new Map();

  for (const { caminho, texto } of arquivos.fontes) {
    for (const { pacote, versao } of extrairVersoesCravadas(texto)) {
      const alvo = `${pacote}@${versao}`;
      if (!vistos.has(alvo)) vistos.set(alvo, new Set());
      vistos.get(alvo).add(caminho);
    }
  }

  for (const [alvo, arquivos_afetados] of vistos) {
    const arroba = alvo.lastIndexOf('@');
    const nome = alvo.slice(0, arroba);
    const versao = alvo.slice(arroba + 1);
    const faixa = declaradas.get(nome);
    const listaArquivos = [...arquivos_afetados].slice(0, 3).join(', ');
    // A versao cravada tem de caber na faixa do package.json. Se nao cabe, o
    // import puxa um pacote que o projeto nao instalou: verde so na maquina
    // de quem tem o tarball antigo no cache do Deno.
    if (faixa && !(faixa === versao || faixa === `^${versao}` || faixa === `~${versao}`)) {
      problemas.push(
        `"${alvo}" e importado em ${listaArquivos}, mas o package.json declara "${nome}": "${faixa}". Sao fontes diferentes: o node_modules/deno.lock resolvido tem a versao do package.json, entao num runner limpo o "deno check --frozen" falha com "Could not find a matching package". Use a versao que o package.json declara.`,
      );
      continue;
    }
    // Versao cravada exata nao aparece na secao `specifiers` (o Deno guarda o
    // range la); o que prova que ela foi resolvida é o tarball na secao `npm`.
    const resolvida = noLock.has(alvo) || instalaveis.has(alvo);
    if (!resolvida) {
      const lista = [...arquivos_afetados].slice(0, 3).join(', ');
      const mais = arquivos_afetados.size > 3 ? ` (+${arquivos_afetados.size - 3})` : '';
      problemas.push(
        `"${alvo}" e importado em ${lista}${mais}, mas o deno.lock nao resolve essa versao. Num runner limpo o "deno check --frozen" falha com "Could not find a matching package". Alinhe o import com a versao do package.json/deno.lock.`,
      );
    } else if (noLock.has(alvo) && !instalaveis.has(alvo)) {
      problemas.push(
        `"${alvo}" esta nos specifiers do deno.lock mas sem tarball resolvido na secao "npm": num runner limpo o --frozen nao consegue instalar. Rode "deno install" e commite o deno.lock.`,
      );
    }
  }
  return problemas;
}

export function verificar(raiz = RAIZ) {
  const dir = join(raiz, 'supabase', 'functions');
  const fontes = listarArquivos(dir).map((caminho) => ({
    caminho: relative(raiz, caminho).replace(/\\/g, '/'),
    texto: readFileSync(caminho, 'utf8'),
  }));
  return conferir({
    fontes,
    lock: readFileSync(join(raiz, 'deno.lock'), 'utf8'),
    pkg: readFileSync(join(raiz, 'package.json'), 'utf8'),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problemas = verificar();
  for (const p of problemas) console.error(`::error::${p}`);
  if (problemas.length) {
    console.error(`\n${problemas.length} import(s) npm com versao que o lockfile nao resolve.`);
    process.exit(1);
  }
  console.log('Imports npm das Edge Functions OK: toda versao cravada existe no deno.lock.');
}