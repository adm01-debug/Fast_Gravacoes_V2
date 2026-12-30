#!/usr/bin/env node
/**
 * Quality Gate — Fronteira de dados (UI não fala direto com o banco)
 *
 * Componente e página devem pedir dado a um hook ou serviço, não chamar o
 * client do Supabase na mão. Hoje 46 arquivos de `src/components/**` e
 * `src/pages/**` chamam `.from()`, `.rpc()` ou `functions.invoke()` direto e
 * nada no CI impede o 47º. Este gate congela a lista atual e reprova qualquer
 * arquivo NOVO que cruze a fronteira — os já listados são dívida conhecida,
 * corrigida em outra tarefa.
 *
 * A detecção é pela AST do TypeScript, não por regex: o gate resolve o nome
 * local importado de `@/integrations/supabase/client` e só marca chamadas
 * nesse binding. Isso pega a cadeia quebrada em várias linhas
 * (`await supabase\n  .from(...)`), que um grep por linha perde, e ignora
 * `Array.from(...)` ou um `supabase` que não venha do client.
 *
 * O baseline guarda a LISTA de arquivos, não só o total: o erro aponta qual
 * arquivo entrou, e trocar um arquivo por outro (total igual) não passa.
 *
 * Uso:
 *   node scripts/check-fronteira-dados.mjs          # valida contra baseline
 *   node scripts/check-fronteira-dados.mjs --list   # idem, listando cada chamada
 *   node scripts/check-fronteira-dados.mjs --update # atualiza baseline (só reduzir!)
 *   node scripts/check-fronteira-dados.mjs --update --force  # aceita aumento (justifique na PR)
 *
 * Saída: 0 = ok · 1 = gate reprovou · 2 = o gate não conseguiu rodar.
 * No CI (`CI=true`) o baseline precisa ser IGUAL à lista real: baseline com
 * arquivo que já foi corrigido (folga) também reprova.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, relative, basename } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
// Independente de cwd: tudo deriva da localização deste arquivo.
const ROOT = join(__dirname, '..');
const ALVOS = [join('src', 'components'), join('src', 'pages')];
const BASELINE_FILE = join(ROOT, '.fronteira-dados-baseline.json');
const KNOWN_FLAGS = new Set(['--update', '--force', '--list']);

let tsModule;
async function loadTs() {
  if (!tsModule) {
    try {
      tsModule = (await import('typescript')).default;
    } catch (err) {
      throw new Error(
        `não foi possível carregar o pacote "typescript" (rode npm ci --legacy-peer-deps): ${err?.message ?? err}`,
      );
    }
  }
  return tsModule;
}

/** Arquivo entra na conta? `rel` é relativo à raiz do repo, com `/`. */
export function isCounted(rel) {
  if (!/\.(ts|tsx|mts|cts)$/.test(rel)) return false;
  if (/\.(test|spec)\./.test(basename(rel))) return false;
  return true;
}

/**
 * Nomes locais do client do Supabase neste arquivo. Cobre o `import` estático
 * e o dinâmico (`const { supabase } = await import('.../client')`), que é
 * usado de verdade no repo e, se ficasse de fora, seria um buraco no gate.
 */
export function clientBindings(ts, sf) {
  const nomes = new Set();
  // Cobre '@/integrations/supabase/client' e o caminho relativo equivalente.
  const doClient = (spec) => spec && ts.isStringLiteral(spec) && /supabase\/client$/.test(spec.text);
  const addPadrao = (name) => {
    if (ts.isIdentifier(name)) nomes.add(name.text);
    else if (ts.isObjectBindingPattern(name)) {
      for (const el of name.elements) if (ts.isIdentifier(el.name)) nomes.add(el.name.text);
    }
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && doClient(node.moduleSpecifier)) {
      const clause = node.importClause;
      if (clause) {
        if (clause.name) nomes.add(clause.name.text);
        const nb = clause.namedBindings;
        if (nb) {
          if (ts.isNamespaceImport(nb)) nomes.add(nb.name.text);
          else for (const el of nb.elements) nomes.add(el.name.text); // `name` = alias local
        }
      }
    } else if (ts.isVariableDeclaration(node) && node.initializer) {
      const init = ts.isAwaitExpression(node.initializer) ? node.initializer.expression : node.initializer;
      if (
        ts.isCallExpression(init) &&
        init.expression.kind === ts.SyntaxKind.ImportKeyword &&
        doClient(init.arguments[0])
      ) {
        addPadrao(node.name);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return nomes;
}

/** Chamadas que cruzam a fronteira: [{ line, metodo }], em ordem de arquivo. */
export function findDbCalls(ts, text, fileName = 'x.ts') {
  if (!/supabase\/client/.test(text)) return []; // sem o client, não há o que parsear
  const kind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, false, kind);
  const bindings = clientBindings(ts, sf);
  if (!bindings.size) return [];
  const ehClient = (expr) => ts.isIdentifier(expr) && bindings.has(expr.text);
  const hits = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const acesso = node.expression;
      const metodo = acesso.name.text;
      const direto =
        (metodo === 'from' || metodo === 'rpc') && ehClient(acesso.expression)
          ? metodo
          : metodo === 'invoke' &&
              ts.isPropertyAccessExpression(acesso.expression) &&
              acesso.expression.name.text === 'functions' &&
              ehClient(acesso.expression.expression)
            ? 'functions.invoke'
            : null;
      if (direto) {
        hits.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, metodo: direto });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

/** Varre os alvos: { arquivos: string[] (ordenado), chamadas: [{file,line,metodo}] }. */
export function collect(ts, root = ROOT, alvos = ALVOS) {
  const chamadas = [];
  const walk = (dir) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(full);
        continue;
      }
      if (!entry.isFile()) continue; // symlink, socket etc. — fora do fonte versionado
      const rel = relative(root, full).replaceAll('\\', '/');
      if (!isCounted(rel)) continue;
      for (const hit of findDbCalls(ts, readFileSync(full, 'utf8'), entry.name)) {
        chamadas.push({ file: rel, ...hit });
      }
    }
  };
  for (const alvo of alvos) {
    const dir = join(root, alvo);
    if (existsSync(dir)) walk(dir);
  }
  return { arquivos: [...new Set(chamadas.map((c) => c.file))].sort(), chamadas };
}

/** Lê o baseline: { state: 'missing' | 'invalid' | 'ok', arquivos?, detail? }. */
export function readBaseline(file) {
  if (!existsSync(file)) return { state: 'missing' };
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    return { state: 'invalid', detail: `JSON inválido (${err.message})` };
  }
  const arquivos = parsed?.arquivos;
  if (!Array.isArray(arquivos) || arquivos.some((a) => typeof a !== 'string')) {
    return { state: 'invalid', detail: '"arquivos" precisa ser uma lista de caminhos' };
  }
  const total = parsed?.total;
  if (typeof total !== 'number' || total !== arquivos.length) {
    return { state: 'invalid', detail: `"total" (${JSON.stringify(total)}) não bate com "arquivos" (${arquivos.length})` };
  }
  return { state: 'ok', arquivos: [...arquivos].sort() };
}

/** Decisão do modo validação: { code, verdict, novos, sumidos }. Pura, para teste. */
export function decide({ atuais, baseline, ci }) {
  const base = new Set(baseline);
  const agora = new Set(atuais);
  const novos = atuais.filter((f) => !base.has(f));
  const sumidos = baseline.filter((f) => !agora.has(f));
  if (novos.length) return { code: 1, verdict: 'regrediu', novos, sumidos };
  if (sumidos.length) return ci ? { code: 1, verdict: 'baseline-frouxo', novos, sumidos } : { code: 0, verdict: 'reduziu', novos, sumidos };
  return { code: 0, verdict: 'igual', novos, sumidos };
}

const fmtChamadas = (chamadas) => chamadas.map((c) => `   ${c.file}:${c.line} (${c.metodo})`).join('\n');
const fmtArquivos = (arquivos) => arquivos.map((f) => `   ${f}`).join('\n');

export async function main(argv = process.argv.slice(2), env = process.env) {
  const unknown = argv.filter((a) => !KNOWN_FLAGS.has(a));
  if (unknown.length) {
    console.error(
      `check-fronteira-dados: argumento desconhecido: ${unknown.join(' ')} (aceitos: ${[...KNOWN_FLAGS].join(', ')})`,
    );
    return 2;
  }
  const update = argv.includes('--update');
  const force = argv.includes('--force');
  const list = argv.includes('--list');

  const existentes = ALVOS.filter((alvo) => existsSync(join(ROOT, alvo)));
  if (!existentes.length) {
    console.error(`check-fronteira-dados: nenhum de ${ALVOS.join(', ')} existe em ${ROOT} — nada foi contado.`);
    return 2;
  }
  const ts = await loadTs();
  const { arquivos, chamadas } = collect(ts, ROOT, existentes);
  const prev = readBaseline(BASELINE_FILE);

  if (update) {
    // Ratchet "só reduzir": rejeita arquivo novo no baseline (a menos que --force).
    const novos = prev.state === 'ok' ? arquivos.filter((f) => !prev.arquivos.includes(f)) : [];
    if (novos.length && !force) {
      console.error(`❌ Recusando aumentar baseline: ${novos.length} arquivo(s) novo(s) falando direto com o banco.`);
      console.error(fmtArquivos(novos));
      console.error(`   Mova o acesso para um hook ou serviço, ou use --force se for inevitável.`);
      return 1;
    }
    writeFileSync(
      BASELINE_FILE,
      JSON.stringify({ total: arquivos.length, arquivos, updatedAt: new Date().toISOString() }, null, 2) + '\n',
    );
    console.log(
      `✅ Baseline atualizada: ${arquivos.length} arquivo(s) de componente/página com acesso direto` +
        `${novos.length ? ' (--force)' : ''}.`,
    );
    return 0;
  }

  // Baseline ausente ou corrompido NÃO é "tudo certo": sem a referência o gate
  // não sabe o que é dívida conhecida e o que é regressão.
  if (prev.state !== 'ok') {
    console.error(
      prev.state === 'missing'
        ? `❌ QUALITY GATE FALHOU: ${relative(ROOT, BASELINE_FILE)} não existe.`
        : `❌ QUALITY GATE FALHOU: ${relative(ROOT, BASELINE_FILE)} inválido — ${prev.detail}.`,
    );
    console.error(`   Contagem atual: ${arquivos.length}. Para (re)criar: node scripts/check-fronteira-dados.mjs --update`);
    return 1;
  }

  console.log(
    `📊 Componentes/páginas falando direto com o banco — baseline: ${prev.arquivos.length} | atual: ${arquivos.length}`,
  );
  if (list && chamadas.length) console.log(fmtChamadas(chamadas));

  const { code, verdict, novos, sumidos } = decide({ atuais: arquivos, baseline: prev.arquivos, ci: Boolean(env.CI) });
  if (verdict === 'regrediu') {
    console.error(`\n❌ QUALITY GATE FALHOU: ${novos.length} arquivo(s) novo(s) chamando o banco direto da UI.`);
    console.error(fmtArquivos(novos));
    console.error(`   Componente e página pedem dado a um hook (src/hooks, src/features/*/hooks) ou serviço,`);
    console.error(`   que concentra query, cache, erro e tipo. Chamar .from/.rpc/functions.invoke na tela`);
    console.error(`   espalha regra de negócio e deixa o acesso sem teste.`);
    console.error(`   Chamadas nesses arquivos:\n${fmtChamadas(chamadas.filter((c) => novos.includes(c.file)))}`);
  } else if (verdict === 'baseline-frouxo') {
    console.error(`\n❌ QUALITY GATE FALHOU: baseline lista ${sumidos.length} arquivo(s) que não acessam mais o banco direto.`);
    console.error(fmtArquivos(sumidos));
    console.error(`   O ratchet só aperta: rode node scripts/check-fronteira-dados.mjs --update e commite o .fronteira-dados-baseline.json.`);
  } else if (verdict === 'reduziu') {
    console.log(`\n🎉 Redução detectada (-${sumidos.length}). Rode: node scripts/check-fronteira-dados.mjs --update`);
  }
  return code;
}

// Só executa quando chamado direto (realpath: funciona via symlink e com caminho exótico).
const isDirect = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (isDirect) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      // Qualquer falha em contar não pode passar o ratchet como se fosse 0.
      console.error('check-fronteira-dados: falha ao varrer os componentes:', err?.message ?? err);
      process.exit(2);
    },
  );
}
