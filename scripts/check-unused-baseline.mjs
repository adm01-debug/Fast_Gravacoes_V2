#!/usr/bin/env node
/**
 * Quality Gate — Baseline de código morto (AT.81)
 *
 * `@typescript-eslint/no-unused-vars` estava `off`: import, variável e
 * parâmetro sem uso entravam sem ninguém ver — inclusive import de componente
 * que ninguém mais monta. Ligar a regra de uma vez produzia ~330 ocorrências
 * herdadas e o lint do CI (`--max-warnings 0`) ficaria vermelho para todo mundo.
 *
 * Este gate conta as ocorrências com a regra ligada por override e reprova
 * qualquer AUMENTO em relação a `.unused-baseline.json`. Quem remove código
 * morto roda `--update` e o número cai (só reduzir; `--force` aceita aumento e
 * precisa ser justificado na PR).
 *
 * Uso:
 *   node scripts/check-unused-baseline.mjs            # valida contra baseline
 *   node scripts/check-unused-baseline.mjs --list     # idem, listando por arquivo
 *   node scripts/check-unused-baseline.mjs --update   # grava baseline (só reduzir)
 *   node scripts/check-unused-baseline.mjs --update --force
 *
 * Saída: 0 = ok · 1 = gate reprovou · 2 = o gate não conseguiu rodar.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const BASELINE_FILE = join(ROOT, '.unused-baseline.json');
const REGRA = '@typescript-eslint/no-unused-vars';
const ALVOS = ['src', 'supabase/functions', 'tests'];
const KNOWN_FLAGS = new Set(['--update', '--force', '--list']);

export const OPCOES_REGRA = { argsIgnorePattern: '^_', varsIgnorePattern: '^_' };

/** Conta ocorrências a partir da saída JSON do ESLint. */
export function contarOcorrencias(resultados) {
  const porArquivo = {};
  let total = 0;
  for (const arquivo of resultados) {
    const nome = relative(ROOT, arquivo.filePath);
    for (const msg of arquivo.messages) {
      if (msg.ruleId !== REGRA) continue;
      total += 1;
      porArquivo[nome] = (porArquivo[nome] ?? 0) + 1;
    }
  }
  return { total, porArquivo };
}

/** Decide o resultado do gate. `ci` exige baseline == contagem. */
export function decidir({ total, baseline, ci }) {
  if (!Number.isInteger(baseline)) {
    return { ok: false, motivo: 'baseline ausente ou inválido — rode --update' };
  }
  if (total > baseline) {
    return { ok: false, motivo: `${total - baseline} novo(s) import/variável sem uso (${baseline} -> ${total})` };
  }
  if (ci && total < baseline) {
    return { ok: false, motivo: `baseline acima do real (${baseline} > ${total}) — rode --update` };
  }
  return { ok: true, motivo: `${total} ocorrência(s), baseline ${baseline}` };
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

export function executarEslint() {
  const regra = JSON.stringify({ [REGRA]: ['warn', OPCOES_REGRA] });
  const res = spawnSync(
    'npx',
    ['eslint', ...ALVOS, '-f', 'json', '--rule', regra],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' },
  );
  const saida = (res.stdout ?? '').trim();
  if (!saida.startsWith('[')) {
    throw new Error(`eslint não devolveu JSON: ${(res.stderr ?? '').slice(0, 400)}`);
  }
  return JSON.parse(saida);
}

function main(argv) {
  for (const flag of argv) {
    if (!KNOWN_FLAGS.has(flag)) {
      console.error(`flag desconhecida: ${flag}`);
      return 2;
    }
  }

  let resultados;
  try {
    resultados = executarEslint();
  } catch (err) {
    console.error(`gate não conseguiu rodar: ${err.message}`);
    return 2;
  }

  const { total, porArquivo } = contarOcorrencias(resultados);

  if (argv.includes('--list')) {
    for (const [arquivo, n] of Object.entries(porArquivo).sort((a, b) => b[1] - a[1])) {
      console.log(`${String(n).padStart(3)}  ${arquivo}`);
    }
  }

  const baseline = lerBaseline();

  if (argv.includes('--update')) {
    if (baseline !== null && total > baseline && !argv.includes('--force')) {
      console.error(`recusado: aumento de ${baseline} para ${total}. Use --force e justifique na PR.`);
      return 1;
    }
    writeFileSync(BASELINE_FILE, JSON.stringify({ total }, null, 2) + '\n', 'utf8');
    console.log(`baseline atualizado: ${total}`);
    return 0;
  }

  const ci = process.env.CI === 'true';
  const veredito = decidir({ total, baseline, ci });
  if (!veredito.ok) {
    console.error(`✖ código morto: ${veredito.motivo}`);
    if (porArquivo && argv.includes('--list') === false) {
      console.error('detalhe por arquivo: node scripts/check-unused-baseline.mjs --list');
    }
    return 1;
  }
  console.log(`✔ código morto: ${veredito.motivo}`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main(process.argv.slice(2)));
}