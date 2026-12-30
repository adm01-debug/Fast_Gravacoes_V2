#!/usr/bin/env node
/**
 * Generates dist/bundle-report.json with per-chunk sizes (raw + gzip)
 * and enforces budgets defined in bundle-budget.json.
 *
 * Exit codes:
 *   0 = OK
 *   1 = budget exceeded (fail CI)
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, appendFileSync, realpathSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, relative, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');
const BUDGET_FILE = join(ROOT, 'bundle-budget.json');
const OUT_JSON = join(DIST, 'bundle-report.json');
const OUT_MD = join(DIST, 'bundle-report.md');

const toKb = (bytes) => +(bytes / 1024).toFixed(2);

/** Default budget used when bundle-budget.json is absent (kept for compat). */
export const DEFAULT_BUDGET = {
  defaults: { maxChunkKb: 500, maxAssetKb: 1000, maxTotalKb: 10000 },
  chunks: {},
  entrypoints: {},
};

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, files);
    else files.push({ path: full, size: st.size });
  }
  return files;
}

/**
 * Strip a trailing content hash from a Vite bundle filename. Vite hash length
 * is configurable with `[hash:N]` (commonly 8 or 16 chars; base64url, so `-`
 * and `_` are valid hash chars). We therefore match a trailing `-` followed by
 * exactly one of the known hash lengths — never a greedy run that would swallow
 * name segments like `lib-mermaid`, nor a short run that would keep a hash
 * containing dashes.
 */
export function chunkNameFromFile(name) {
  const base = basename(name).replace(/\.(js|css|mjs)$/i, '');
  const hash = base.match(/-[A-Za-z0-9_-]{8}$/) || base.match(/-[A-Za-z0-9_-]{16}$/)
    || base.match(/-[A-Za-z0-9_-]{20}$/) || base.match(/-[A-Za-z0-9_-]{32}$/)
    || base.match(/-[A-Za-z0-9_-]{64}$/);
  return hash ? base.slice(0, hash.index) : base;
}

/**
 * Nome estavel de um chunk: alem do hash do Vite, remove o hash que
 * bibliotecas embutem no proprio nome do arquivo. O mermaid gera
 * `elk-XV6XMXQE.mjs`, e esse sufixo muda a cada release — um budget preso a
 * `elk-XV6XMXQE` protegia o chunk so enquanto a versao do mermaid nao mudasse.
 * Um segmento final de 8+ chars maiusculos e tratado como sufixo de versao.
 */
export function chunkBudgetKey(chunk) {
  if (!chunk) return chunk;
  if (/^[A-Za-z0-9]{8,}$/.test(chunk)) return chunk; // "vendor-react" nao, "DOFTEvZa" nao deveria existir
  const semSufixo = chunk.replace(/-[A-Z0-9]{8,}$/, '');
  return semSufixo || chunk;
}

/**
 * Lê `.vite/manifest.json` e devolve o grafo de importações estáticas:
 * { porArquivo: Map<arquivo, string[]>, entradaDe: Map<chave, arquivo> }.
 * O manifesto é a única fonte confiável do que um chunk carrega — nome de
 * arquivo não diz nada sobre importação.
 */
export function readManifest(distDir) {
  const file = join(distDir, '.vite', 'manifest.json');
  if (!existsSync(file)) return null;
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const porArquivo = new Map();
  for (const item of Object.values(raw)) {
    if (!item.file) continue;
    // O CSS de um chunk não tem item próprio no manifesto: aparece em `css`
    // do item que o carrega. Sem isso o CSS da rota nunca entrava na conta.
    const css = Array.isArray(item.css) ? item.css : [];
    porArquivo.set(item.file, [...(Array.isArray(item.imports) ? item.imports : []), ...css]);
    // O CSS é filho do item e não tem item próprio: precisa existir como nó,
    // senão a rota é acusada de "chunk fora do manifesto".
    for (const arquivoCss of css) if (!porArquivo.has(arquivoCss)) porArquivo.set(arquivoCss, []);
  }
  const { chaveParaArquivo } = indexarChaves(raw);
  return { porArquivo: grafoPorArquivo(porArquivo, chaveParaArquivo) };
}

function indexarChaves(raw) {
  return { chaveParaArquivo: new Map(Object.entries(raw).map(([k, v]) => [k, v.file])) };
}

/** Converte chaves do manifesto (que apontam para `src/...`) em arquivos do dist. */
function grafoPorArquivo(porArquivo, chaveParaArquivo) {
  const resolvido = new Map();
  for (const [arquivo, imports] of porArquivo) {
    resolvido.set(arquivo, imports.map((i) => chaveParaArquivo.get(i) ?? i).filter(Boolean));
  }
  return resolvido;
}

/**
 * Fechamento transitivo das importações estáticas de um conjunto de arquivos.
 * `visitarArquivo(arquivo)` devolve os arquivos que ELE importa. Puro e testável.
 */
export function fechamentoEstatico(arquivosIniciais, visitarArquivo) {
  const vistos = new Set();
  const fila = [...arquivosIniciais];
  while (fila.length) {
    const atual = fila.pop();
    if (!atual || vistos.has(atual)) continue;
    vistos.add(atual);
    for (const importado of visitarArquivo(atual) ?? []) {
      if (!vistos.has(importado)) fila.push(importado);
    }
  }
  return vistos;
}

/**
 * Collect enforced-budget violations for a list of measured files.
 * Pure and unit-testable; returns [{ message }] — empty means pass.
 *
 * `manifest` (de readManifest) faz o orçamento por rota somar o fechamento
 * transitivo. Sem ele, a rota soma só o chunk casado e o número é falso-verde.
 */
export function collectViolations(files, budget, manifest = null) {
  const { defaults = {}, chunks = {}, entrypoints = {} } = budget || {};
  const violations = [];
  const totalGzipKb = +files.reduce((s, f) => s + (f.gzipKb ?? 0), 0).toFixed(2);

  if (defaults.maxTotalKb && totalGzipKb > defaults.maxTotalKb) {
    violations.push(`Total gzip ${totalGzipKb}KB > limite ${defaults.maxTotalKb}KB`);
  }

  for (const f of files) {
    const isCss = f.file.endsWith('.css');
    // hasOwn: um chunk chamado `constructor`/`toString` não pode ler o protótipo como "budget".
    const chave = Object.hasOwn(chunks, f.chunk) ? f.chunk : chunkBudgetKey(f.chunk);
    const limit = (Object.hasOwn(chunks, chave) ? chunks[chave] : undefined)
      // Chave sem sufixo casa por prefixo: `elk` cobre `elk-<HASH>` e
      // `elk-<HASH>-<HASH>`, cujo sufixo muda a cada build.
      ?? (Object.entries(chunks).find(([k]) => !k.includes('-') && f.chunk.startsWith(`${k}-`))?.[1])
      ?? (isCss ? defaults.maxCssKb ?? defaults.maxAssetKb : defaults.maxChunkKb);
    if (limit && f.gzipKb > limit) {
      violations.push(`Chunk "${f.chunk}" (${f.file}) ${f.gzipKb}KB gzip > limite ${limit}KB`);
    }
  }

  for (const [route, limit] of Object.entries(entrypoints)) {
    // Lazy pages are chunked under the component name (AuthPage, KioskPage,
    // OperatorView...), not the route slug — so budgets allow an explicit
    // map route→chunk names. When present, match exact names only. Without
    // it, fall back to prefix-exact on the derived key ('/'→'index').
    const alias = budget?.entrypointChunks?.[route];
    let matched;
    if (Array.isArray(alias) && alias.length) {
      const names = alias.map((c) => c.toLowerCase());
      matched = files.filter((f) => names.includes((f.chunk || '').toLowerCase()));
      if (!matched.length) {
        violations.push(`Rota "${route}": nenhum chunk do build corresponde a ${JSON.stringify(alias)} — budget não avaliado`);
      }
    } else {
      const key = route === '/' ? 'index' : route.replace(/^\//, '').replace(/\//g, '-');
      // Prefix-exact match: '/'→'index' must not accidentally capture chunks like
      // 'index-page' or 'auth-index' that merely *contain* the key substring.
      matched = files.filter((f) => {
        const chunk = (f.chunk || '').toLowerCase();
        return chunk === key.toLowerCase() || chunk.startsWith(`${key.toLowerCase()}-`);
      });
      if (!matched.length) {
        violations.push(`Rota "${route}": nenhum chunk casa com "${key}" (considere declarar entrypointChunks) — budget não avaliado`);
      }
    }
    if (!matched.length) continue;
    let porContagem = matched;
    let sufixo = '';
    if (manifest) {
      // Sem entrada no manifesto não há grafo: contar 0 importados seria
      // falso-verde, então a rota não é avaliada.
      const semEntrada = matched.filter((f) => !manifest.porArquivo.has(f.file)).length;
      if (semEntrada) {
        violations.push(
          `Rota "${route}": ${semEntrada} chunk(s) não aparecem no manifesto — orçamento não avaliado`,
        );
        continue;
      }
      // Só os arquivos alcançáveis a partir das entradas estáticas da rota:
      // importação dinâmica NÃO entra (não é carregada junto com a rota).
      const entradas = fechamentoEstatico(
        matched.map((f) => f.file),
        (arq) => manifest.porArquivo.get(arq),
      );
      porContagem = files.filter((f) => entradas.has(f.file));
      if (porContagem.length > matched.length) {
        sufixo = ` (${porContagem.length} arquivos, com as importações estáticas)`;
      }
    }
    const sum = +porContagem.reduce((s, f) => s + f.gzipKb, 0).toFixed(2);
    if (sum > limit) {
      violations.push(`Rota "${route}" soma ${sum}KB gzip > limite ${limit}KB${sufixo}`);
    }
  }

  return violations;
}

/**
 * Budgets de `chunks` que não casam com nenhum chunk do build: o limite existe no arquivo
 * mas não protege nada (chunk renomeado/removido no vite.config). Aviso, não violação —
 * um chunk pode sumir legitimamente por tree-shaking.
 */
export function collectStaleBudgets(files, budget) {
  const built = new Set();
  for (const f of files) {
    built.add(f.chunk);
    built.add(chunkBudgetKey(f.chunk));
  }
  return Object.keys(budget?.chunks ?? {}).filter((name) => !built.has(name)).sort();
}

/** Valida a forma do bundle-budget.json — `null`/`[]`/tipos errados não podem virar "sem limites". */
export function validateBudget(budget) {
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(budget)) throw new Error('bundle-budget.json precisa ser um objeto JSON.');
  for (const key of ['defaults', 'chunks', 'entrypoints', 'entrypointChunks']) {
    if (budget[key] !== undefined && !isObj(budget[key])) {
      throw new Error(`bundle-budget.json: "${key}" precisa ser um objeto.`);
    }
  }
  for (const key of ['defaults', 'chunks', 'entrypoints']) {
    for (const [name, limit] of Object.entries(budget[key] ?? {})) {
      if (typeof limit !== 'number' || !Number.isFinite(limit) || limit <= 0) {
        throw new Error(`bundle-budget.json: ${key}["${name}"] precisa ser número > 0, veio ${JSON.stringify(limit)}.`);
      }
    }
  }
  return budget;
}

/** Walk dist and measure every JS/CSS/mjs asset (excluding .map). Pure-ish, cwd-based. */
export function measureFiles() {
  return walk(DIST)
    .filter((f) => /\.(js|css|mjs)$/i.test(f.path) && !f.path.endsWith('.map'))
    .map((f) => {
      const content = readFileSync(f.path);
      return {
        file: relative(DIST, f.path),
        chunk: chunkNameFromFile(f.path),
        sizeKb: toKb(f.size),
        gzipKb: toKb(gzipSync(content).length),
      };
    })
    .sort((a, b) => b.gzipKb - a.gzipKb);
}

export async function main() {
  if (!existsSync(DIST)) {
    console.error('❌ dist/ não encontrado. Rode `npm run build` antes.');
    process.exit(1);
  }

  const budget = validateBudget(
    existsSync(BUDGET_FILE) ? JSON.parse(readFileSync(BUDGET_FILE, 'utf8')) : DEFAULT_BUDGET,
  );

  const files = measureFiles();

  const totalKb = +files.reduce((s, f) => s + f.sizeKb, 0).toFixed(2);
  const totalGzipKb = +files.reduce((s, f) => s + f.gzipKb, 0).toFixed(2);

  const report = {
    generatedAt: new Date().toISOString(),
    commit: process.env.GITHUB_SHA || null,
    branch: process.env.GITHUB_REF_NAME || null,
    totals: { sizeKb: totalKb, gzipKb: totalGzipKb, fileCount: files.length },
    files,
  };

  writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));

  // ── Enforce budgets ───────────────────────────────────────────
  const manifest = readManifest(DIST);
  if (!manifest) {
    // Orçamento por rota sem grafo seria número falso-verde: é melhor o portão
    // recusar do que aprovar medindo o chunk errado.
    console.error('❌ dist/.vite/manifest.json não encontrado — rode `npm run build` com `manifest: true`.');
    process.exit(1);
  }
  const violations = collectViolations(files, budget, manifest);
  const stale = collectStaleBudgets(files, budget);

  // ── Markdown summary ──────────────────────────────────────────
  const top = files.slice(0, 15);
  const md = [
    `# 📦 Bundle Report`,
    ``,
    `**Commit:** \`${report.commit ?? 'local'}\` · **Branch:** \`${report.branch ?? 'local'}\``,
    `**Total:** ${totalKb} KB (${totalGzipKb} KB gzip) em ${files.length} arquivos`,
    ``,
    `## Top 15 chunks (gzip)`,
    ``,
    `| Chunk | Arquivo | Raw (KB) | Gzip (KB) |`,
    `| --- | --- | ---: | ---: |`,
    ...top.map((f) => `| \`${f.chunk}\` | \`${f.file}\` | ${f.sizeKb} | ${f.gzipKb} |`),
    ``,
    violations.length
      ? `## ❌ Violações de budget (${violations.length})\n\n${violations.map((v) => `- ${v}`).join('\n')}`
      : `## ✅ Todos os budgets respeitados`,
    ``,
    ...(stale.length
      ? [`## ⚠️ Budgets sem chunk no build (${stale.length})`, ``,
         `Limites declarados em \`bundle-budget.json\` que não protegem nada hoje: ${stale.map((c) => `\`${c}\``).join(', ')}`, ``]
      : []),
  ].join('\n');

  writeFileSync(OUT_MD, md);

  console.log(md);

  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
  }

  if (violations.length) {
    console.error(`\n❌ ${violations.length} violação(ões) de budget — falhando o build.`);
    process.exit(1);
  }

  console.log('\n✅ Bundle dentro dos limites.');
}

// Run only when executed directly (not when imported by tests).
// realpath: via symlink o script não pode "não rodar" e sair 0 sem medir nada.
const isDirect = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (isDirect) {
  main().catch((err) => {
    console.error('❌ bundle-report falhou:', err);
    process.exit(1);
  });
}
