#!/usr/bin/env node
/**
 * Quality Gate - Tela falando direto com o banco (AT.13)
 *
 * `src/components` e `src/pages` importando `@/integrations/supabase/client`
 * significam que a tela conhece o banco: faz `.from()`, `.rpc()`, `.select()`
 * inline. Quando schema, coluna ou policy muda, a quebra aparece na UI e nao
 * num hook testavel. Eram 53 arquivos em 05/12 e 96 hoje - a tendencia esta
 * errada e ninguem ve.
 *
 * Proibir de uma vez deixaria o lint vermelho em 96 arquivos. Este gate trava
 * o numero atual em `.ui-db-imports-baseline.json` e reprova qualquer aumento.
 * Migrar uma tela para hook/feature baixa o number com `--update`.
 *
 * Uso:
 *   node scripts/check-ui-db-imports.mjs            # valida contra baseline
 *   node scripts/check-ui-db-imports.mjs --list     # idem, listando os arquivos
 *   node scripts/check-ui-db-imports.mjs --update   # grava baseline (so reduzir)
 *   node scripts/check-ui-db-imports.mjs --update --force
 *
 * Saida: 0 = ok - 1 = gate reprovou - 2 = o gate nao conseguiu rodar.
 */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const BASELINE_FILE = join(ROOT, '.ui-db-imports-baseline.json');
const CAMADAS = ['src/components', 'src/pages'];
const PADRAO = /from\s+['"]@\/integrations\/supabase\/client['"]/;
const EXT = new Set(['.ts', '.tsx']);

export function normalizar(caminho) {
  return caminho.split(sep).join('/');
}

/** Lista os arquivos das camadas de UI que importam o client do banco. */
export function listarViolacoes(raiz = ROOT) {
  const achados = [];
  for (const camada of CAMADAS) {
    const dir = join(raiz, camada);
    if (!existsSync(dir)) continue;
    for (const arquivo of globSync('**/*', { cwd: dir })) {
      const ext = arquivo.slice(arquivo.lastIndexOf('.'));
      if (!EXT.has(ext)) continue;
      if (arquivo.includes('.test.') || arquivo.includes('.spec.')) continue;
      const conteudo = readFileSync(join(dir, arquivo), 'utf8');
      if (PADRAO.test(conteudo)) {
        achados.push(normalizar(relative(raiz, join(dir, arquivo))));
      }
    }
  }
  return achados.sort();
}

/** Decide o resultado do gate. `ci` exige baseline == contagem. */
export function decidir({ total, baseline, ci }) {
  if (!Number.isInteger(baseline)) {
    return { ok: false, motivo: 'baseline ausente ou invalido - rode --update' };
  }
  if (total > baseline) {
    return { ok: false, motivo: `${total - baseline} novo(s) arquivo(s) de UI importando o client do banco (${baseline} -> ${total})` };
  }
  if (ci && total < baseline) {
    return { ok: false, motivo: `baseline acima do real (${baseline} > ${total}) - rode --update` };
  }
  return { ok: true, motivo: `${total} arquivo(s), baseline ${baseline}` };
}

export function lerBaseline(arquivo = BASELINE_FILE) {
  if (!existsSync(arquivo)) return null;
  try {
    const bruto = JSON.parse(readFileSync(arquivo, 'utf8'));
    return Number.isInteger(bruto.total) ? bruto.total : null;
  } catch {
    return null;
  }
}

function main(argv) {
  const flags = new Set(argv.slice(2));
  const atualizar = flags.has('--update');
  const forcar = flags.has('--force');
  const listar = flags.has('--list');
  const ci = process.env.CI === 'true' || process.env.CI === '1';

  let violacoes;
  try {
    violacoes = listarViolacoes();
  } catch (erro) {
    console.error(`check-ui-db-imports: falha ao varrer a UI: ${erro.message}`);
    return 2;
  }
  const total = violacoes.length;
  const baseline = lerBaseline();

  if (atualizar) {
    if (Number.isInteger(baseline) && total > baseline && !forcar) {
      console.error(`check-ui-db-imports: baseline ${baseline} -> ${total} AUMENTA a divida. --force aceita (justifique na PR).`);
      return 1;
    }
    writeFileSync(BASELINE_FILE, `${JSON.stringify({ total, atualizado_em: new Date().toISOString() }, null, 2)}\n`);
    console.log(`check-ui-db-imports: baseline gravado em ${total}`);
    return 0;
  }

  const resultado = decidir({ total, baseline, ci });
  if (listar && violacoes.length) {
    for (const arquivo of violacoes) console.log(`  ${arquivo}`);
  }
  if (!resultado.ok) {
    console.error(`check-ui-db-imports: ${resultado.motivo}`);
    if (total > (baseline ?? 0)) {
      const novos = violacoes.filter((f) => f.includes('src/')).slice(0, 10);
      if (!listar) for (const arquivo of novos) console.error(`  ${arquivo}`);
    }
    return 1;
  }
  console.log(`check-ui-db-imports: ok - ${resultado.motivo}`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main(process.argv));
}
