// Testes do gate de fronteira de dados — `node --test scripts/check-fronteira-dados.test.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, symlinkSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'module';
const ts = createRequire(import.meta.url)('typescript');
import { findDbCalls, clientBindings, isCounted, readBaseline, decide } from './check-fronteira-dados.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const IMPORT = `import { supabase } from '@/integrations/supabase/client';\n`;
const calls = (code, file = 'x.ts') => findDbCalls(ts, code, file);

test('marca .from, .rpc e functions.invoke no client importado', () => {
  for (const [corpo, esperado] of Object.entries({
    'const r = supabase.from("jobs").select("*");': ['from'],
    'const r = supabase.rpc("calc");': ['rpc'],
    'await supabase.functions.invoke("send");': ['functions.invoke'],
    'await supabase.from("a").select(); await supabase.rpc("b");': ['from', 'rpc'],
  })) {
    assert.deepEqual(calls(IMPORT + corpo).map((c) => c.metodo), esperado, corpo);
  }
});

test('pega a cadeia quebrada em várias linhas (o que um grep por linha perde)', () => {
  const hits = calls(`${IMPORT}const { data } = await supabase\n  .from("qr_scan_history")\n  .select("*");\n`);
  assert.deepEqual(hits, [{ line: 2, metodo: 'from' }]);
});

test('pega o import dinâmico com destructuring', () => {
  const code = `const { supabase } = await import("@/integrations/supabase/client");\nawait supabase.from("error_logs").insert({});\n`;
  assert.deepEqual(calls(code).map((c) => c.metodo), ['from']);
});

test('respeita o alias local do import', () => {
  const code = `import { supabase as sb } from '@/integrations/supabase/client';\nsb.from("x").select();\n`;
  assert.deepEqual(calls(code).map((c) => c.metodo), ['from']);
});

test('não marca o que não é o client do Supabase', () => {
  const casos = [
    `${IMPORT}const a = Array.from(lista);`,
    `${IMPORT}const a = Object.from?.(x);`,
    `${IMPORT}queryClient.from("x");`,
    `${IMPORT}api.functions.invoke("x");`,
    `${IMPORT}supabase.auth.getUser();`, // auth/storage não são o escopo deste gate
    `${IMPORT}supabase.channel("x").subscribe();`,
    `${IMPORT}supabase.storage.from("b").upload();`, // `.storage` quebra a cadeia: base não é o client
    'const supabase = montarFake(); supabase.from("x");', // `supabase` que não vem do client
    'const s = "supabase.from(\'x\')";',
    '// supabase.from("x")',
    'export const nada = 1;',
  ];
  for (const code of casos) assert.deepEqual(calls(code), [], code);
});

test('bindings do client', () => {
  const sf = (code) => ts.createSourceFile('x.ts', code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  assert.deepEqual([...clientBindings(ts, sf(IMPORT))], ['supabase']);
  assert.deepEqual([...clientBindings(ts, sf(`import { supabase } from '../../integrations/supabase/client';`))], ['supabase']);
  assert.deepEqual([...clientBindings(ts, sf(`import { supabase } from '@/lib/outro-client';`))], []);
});

test('seleção de arquivos', () => {
  for (const f of ['src/components/a.tsx', 'src/pages/b.ts', 'src/components/x/c.mts']) {
    assert.equal(isCounted(f), true, f);
  }
  for (const f of ['src/components/a.test.tsx', 'src/pages/b.spec.ts', 'src/components/a.js', 'src/components/a.css']) {
    assert.equal(isCounted(f), false, f);
  }
});

test('decisão do ratchet é por arquivo, não só pelo total', () => {
  const base = ['a.tsx', 'b.tsx'];
  assert.equal(decide({ atuais: ['a.tsx', 'b.tsx'], baseline: base, ci: true }).verdict, 'igual');
  assert.equal(decide({ atuais: ['a.tsx', 'b.tsx', 'c.tsx'], baseline: base, ci: false }).verdict, 'regrediu');
  assert.equal(decide({ atuais: ['a.tsx'], baseline: base, ci: false }).verdict, 'reduziu');
  assert.equal(decide({ atuais: ['a.tsx'], baseline: base, ci: true }).verdict, 'baseline-frouxo');
  // Trocar um arquivo por outro mantém o total e mesmo assim reprova.
  const troca = decide({ atuais: ['a.tsx', 'z.tsx'], baseline: base, ci: false });
  assert.equal(troca.verdict, 'regrediu');
  assert.deepEqual(troca.novos, ['z.tsx']);
});

// ── CLI ponta a ponta num repo-fixture (o script deriva a raiz da própria localização) ──
function fixture(files, baseline) {
  const root = mkdtempSync(join(tmpdir(), 'fronteira dados-')); // espaço no caminho de propósito
  mkdirSync(join(root, 'scripts'));
  copyFileSync(join(HERE, 'check-fronteira-dados.mjs'), join(root, 'scripts', 'check-fronteira-dados.mjs'));
  symlinkSync(join(REPO, 'node_modules'), join(root, 'node_modules'));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  }
  if (baseline !== undefined) writeFileSync(join(root, '.fronteira-dados-baseline.json'), baseline);
  const run = (args = [], env = {}) => {
    const { CI: _ci, ...base } = process.env;
    const r = spawnSync(process.execPath, [join(root, 'scripts', 'check-fronteira-dados.mjs'), ...args], {
      encoding: 'utf8',
      cwd: tmpdir(), // cwd diferente da raiz de propósito
      env: { ...base, ...env },
    });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  return { root, run, done: () => rmSync(root, { recursive: true, force: true }) };
}
const base = (...arquivos) => JSON.stringify({ total: arquivos.length, arquivos });
const UM = { 'src/components/A.tsx': `${IMPORT}export const A = () => supabase.from("jobs").select();\n` };

test('CLI: igual ao baseline passa; arquivo novo reprova dizendo qual', () => {
  const f = fixture(UM, base('src/components/A.tsx'));
  try {
    assert.equal(f.run().code, 0);
    mkdirSync(join(f.root, 'src', 'pages'), { recursive: true });
    writeFileSync(join(f.root, 'src', 'pages', 'Nova.tsx'), `${IMPORT}export const N = () => supabase.rpc("x");\n`);
    const r = f.run();
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /1 arquivo\(s\) novo\(s\)/);
    assert.match(r.out, /src\/pages\/Nova\.tsx/);
    assert.match(r.out, /rpc/);
  } finally { f.done(); }
});

test('CLI: hook e serviço continuam livres — o gate só olha components/ e pages/', () => {
  const f = fixture({
    ...UM,
    'src/hooks/useJobs.ts': `${IMPORT}export const useJobs = () => supabase.from("jobs").select();\n`,
    'src/features/jobs/services/jobsService.ts': `${IMPORT}export const list = () => supabase.rpc("jobs");\n`,
  }, base('src/components/A.tsx'));
  try { const r = f.run(); assert.equal(r.code, 0, r.out); } finally { f.done(); }
});

test('CLI: teste e arquivo não-TS ficam fora', () => {
  const f = fixture({
    'src/components/A.test.tsx': `${IMPORT}supabase.from("x").select();`,
    'src/pages/B.spec.ts': `${IMPORT}supabase.rpc("x");`,
    'src/components/C.js': `${IMPORT}supabase.from("x");`,
  }, base());
  try { const r = f.run(); assert.equal(r.code, 0, r.out); assert.match(r.out, /atual: 0/); } finally { f.done(); }
});

test('CLI: baseline ausente ou corrompido reprova e não cria arquivo', () => {
  const sem = fixture(UM);
  try {
    assert.equal(sem.run().code, 1);
    assert.equal(existsSync(join(sem.root, '.fronteira-dados-baseline.json')), false);
  } finally { sem.done(); }
  for (const conteudo of ['{}', '{"total":1}', '{"arquivos":["a"],"total":2}', '{"arquivos":[1],"total":1}', 'lixo', '[]', '']) {
    const f = fixture(UM, conteudo);
    try { assert.equal(f.run().code, 1, conteudo); } finally { f.done(); }
  }
});

test('CLI: baseline com arquivo já corrigido — local avisa, CI reprova', () => {
  const f = fixture(UM, base('src/components/A.tsx', 'src/pages/Sumiu.tsx'));
  try {
    const local = f.run();
    assert.equal(local.code, 0, local.out);
    assert.match(local.out, /Redução detectada/);
    const ci = f.run([], { CI: 'true' });
    assert.equal(ci.code, 1, ci.out);
    assert.match(ci.out, /src\/pages\/Sumiu\.tsx/);
  } finally { f.done(); }
});

test('CLI: --update só reduz; --force aceita aumento; cria quando ausente', () => {
  const f = fixture(UM, base());
  try {
    assert.equal(f.run(['--update']).code, 1); // A.tsx seria um aumento
    assert.deepEqual(readBaseline(join(f.root, '.fronteira-dados-baseline.json')).arquivos, []);
    assert.equal(f.run(['--update', '--force']).code, 0);
    assert.deepEqual(readBaseline(join(f.root, '.fronteira-dados-baseline.json')).arquivos, ['src/components/A.tsx']);
    writeFileSync(join(f.root, 'src', 'components', 'A.tsx'), 'export const A = () => null;\n');
    assert.equal(f.run(['--update']).code, 0);
    assert.equal(JSON.parse(readFileSync(join(f.root, '.fronteira-dados-baseline.json'), 'utf8')).total, 0);
  } finally { f.done(); }
  const novo = fixture(UM);
  try {
    assert.equal(novo.run(['--update']).code, 0);
    assert.deepEqual(readBaseline(join(novo.root, '.fronteira-dados-baseline.json')).arquivos, ['src/components/A.tsx']);
  } finally { novo.done(); }
});

test('CLI: sem components/ e pages/, ou argumento desconhecido, sai 2 (gate não rodou)', () => {
  const f = fixture({ 'src/hooks/a.ts': 'export const a = 1;\n' }, base());
  try { assert.equal(f.run().code, 2); } finally { f.done(); }
  const g = fixture(UM, base('src/components/A.tsx'));
  try { assert.equal(g.run(['--updat']).code, 2); } finally { g.done(); }
});

test('repo real: lista bate com o baseline versionado', () => {
  const r = spawnSync(process.execPath, [join(HERE, 'check-fronteira-dados.mjs')], {
    encoding: 'utf8',
    env: { ...process.env, CI: 'true' },
  });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
});
