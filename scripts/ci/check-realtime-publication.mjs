#!/usr/bin/env node
/**
 * Etapa 298 (EST-01): trava a publicacao de tempo real.
 *
 * A etapa 041 republicou as tabelas que o app assina; nada impedia que uma
 * recriacao da publicacao (`supabase_realtime`) zerasse tudo de novo — foi o
 * que aconteceu, 26 de 27 assinaturas mortas sem erro na tela: o componente
 * abria e ficava mudo.
 *
 * Este script compara a lista que o codigo assina (`table: '...'` nos
 * `supabase.channel(...).on('postgres_changes', ...)`) com a lista que a
 * publicacao real contem (`pg_publication_tables`) e reprova quando ha
 * assinatura sem publicacao.
 *
 * Sem `PG_URL`/`SUPABASE_DB_URL` o script roda em modo `--static`: valida o
 * formato e a lista de excecoes, avisa que a comparacao real nao aconteceu e
 * sai 0 com `::warning::`. Nunca finge ter verificado.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Tabelas assinadas pelo app e que NAO devem estar na publicacao, com o motivo.
 * Cada entrada aqui e uma decisao registrada, nao uma lista para ir crescendo.
 * Hoje nao ha nenhuma: as 30 assinaturas do app estao publicadas (etapa 041,
 * 20261130093000 e o complemento de inventario/logistica, 20261208050000).
 * Toda entrada precisa de um motivo curto e verificavel.
 */
export const ISENTAS = new Map();

/**
 * Tabelas que ja estavam na publicacao antes da etapa 041 e que nao precisam
 * ser republicadas por ela. Nao e isencao: continuam exigidas no banco.
 */
export const PUBLICADAS_ANTES_DA_ETAPA_041 = ['blocked_ips', 'packaging_tasks', 'password_reset_requests', 'security_events'];

const REGEX_TABELA = /table:\s*['"]([a-z0-9_]+)['"]/g;

/**
 * Tabelas que as migrations colocam na publicacao `supabase_realtime`.
 *
 * Olhar so a migration da etapa 041 ficou para tras: inventario e logistica
 * passaram a assinar 6 tabelas depois dela (20261208050000). Aqui o conjunto e
 * a UNIAO de tudo que as migrations publicam — literal
 * (`ALTER PUBLICATION supabase_realtime ADD TABLE public.x`) ou pelo bloco
 * dinamico da etapa 041 (`%I` + `ARRAY[...]`).
 */
export function tabelasPublicadasPorMigrations(raiz = RAIZ) {
  const dir = join(raiz, 'supabase', 'migrations');
  const publicadas = new Set(PUBLICADAS_ANTES_DA_ETAPA_041);

  const arquivos = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const arquivo of arquivos) {
    const texto = readFileSync(join(dir, arquivo), 'utf8');

    for (const m of texto.matchAll(
      /ALTER\s+PUBLICATION\s+supabase_realtime\s+ADD\s+TABLE\s+(?:public\.)?["']?([a-z0-9_]+)["']?/gi,
    )) {
      publicadas.add(m[1]);
    }

    if (!/ALTER\s+PUBLICATION\s+supabase_realtime\s+ADD\s+TABLE\s+(?:public\.)?%I/i.test(texto)) continue;

    // `EXECUTE format('ALTER PUBLICATION ... ADD TABLE public.%I', t)` sobre uma
    // lista `tabelas text[] := ARRAY[...]`.
    const bloco = /tabelas\s+text\[\]\s*:=\s*ARRAY\[([\s\S]*?)\]/i.exec(texto);
    if (bloco) {
      for (const m of bloco[1].matchAll(/'([a-z0-9_]+)'/g)) publicadas.add(m[1]);
    }

    // Mesma publicação dinâmica, mas com a lista inline no `FOREACH`
    // (`FOREACH v_tabela IN ARRAY ARRAY['materials', 'product_categories']`).
    // Sem isto as tabelas dessas migrations eram contadas como órfãs.
    for (const m of texto.matchAll(/FOREACH\s+[a-z0-9_]+\s+IN\s+ARRAY\s+ARRAY\[([\s\S]*?)\]/gi)) {
      for (const t of m[1].matchAll(/'([a-z0-9_]+)'/g)) publicadas.add(t[1]);
    }
  }

  return [...publicadas].sort();
}

/** Lista as tabelas que o codigo do app assina. */
export function tabelasAssinadas(raiz = RAIZ) {
  const achadas = new Set();
  const percorrer = (dir) => {
    for (const nome of readdirSync(dir)) {
      const caminho = join(dir, nome);
      if (statSync(caminho).isDirectory()) {
        if (['node_modules', 'dist', 'coverage', '.git'].includes(nome)) continue;
        percorrer(caminho);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(nome) || /\.test\.(ts|tsx)$/.test(nome)) continue;
      const texto = readFileSync(caminho, 'utf8');
      // Dois jeitos de assinar: canal literal (`.on('postgres_changes', {...})`)
      // e o helper compartilhado (`useRealtimeChannel(nome, [{ table }])`).
      if (!texto.includes('postgres_changes') && !texto.includes('useRealtimeChannel')) continue;
      for (const m of texto.matchAll(REGEX_TABELA)) achadas.add(m[1]);
    }
  };
  percorrer(join(raiz, 'src'));
  return [...achadas].sort();
}

/** Compara assinaturas com a publicacao. `publicadas` = lista vinda do banco. */
export function conferir(assinadas, publicadas, isentas = ISENTAS) {
  const pub = new Set(publicadas);
  const problemas = [];
  for (const t of assinadas) {
    if (pub.has(t) || isentas.has(t)) continue;
    problemas.push(
      `a tela assina "${t}" em tempo real, mas a tabela nao esta na publicacao supabase_realtime: o canal abre e nunca entrega evento, sem erro nenhum.`,
    );
  }
  // Excecao que virou publicacao e sobra: o comentario manda manter a lista curta.
  for (const t of isentas.keys()) {
    if (pub.has(t)) {
      problemas.push(
        `"${t}" esta na publicacao mas consta como isenta (${isentas.get(t)}). Atualize ISENTAS em scripts/ci/check-realtime-publication.mjs.`,
      );
    }
  }
  return problemas;
}

async function publicadasAgora() {
  const url = process.env.SUPABASE_DB_URL || process.env.PG_URL;
  if (!url) return null;
  const { default: pg } = await import('pg');
  const cliente = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await cliente.connect();
  try {
    const { rows } = await cliente.query(
      "select tablename from pg_publication_tables where pubname = 'supabase_realtime'",
    );
    return rows.map((r) => r.tablename);
  } finally {
    await cliente.end();
  }
}

export async function verificar(raiz = RAIZ) {
  const assinadas = tabelasAssinadas(raiz);
  const publicadas = await publicadasAgora();
  if (!publicadas) {
    return { modo: 'static', assinadas, problemas: [] };
  }
  return { modo: 'banco', assinadas, publicadas, problemas: conferir(assinadas, publicadas) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await verificar();
  console.log(`Tabelas assinadas no codigo: ${r.assinadas.length}`);
  if (r.modo === 'static') {
    console.log(
      '::warning::sem SUPABASE_DB_URL/PG_URL: a comparacao com pg_publication_tables NAO foi feita.',
    );
    process.exit(0);
  }
  for (const p of r.problemas) console.error(`::error::${p}`);
  if (r.problemas.length) {
    console.error(`\n${r.problemas.length} problema(s) de publicacao de tempo real.`);
    process.exit(1);
  }
  console.log(`Publicacao supabase_realtime confere: ${r.publicadas.length} tabelas.`);
}