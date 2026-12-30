// Testes de regressão do audit, em repositórios git descartáveis.
// Rodar: node --test scripts/audit/audit.unit.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RUN = join(AQUI, 'run.mjs');

function repo(arquivos) {
  const root = mkdtempSync(join(tmpdir(), 'audit-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  mkdirSync(join(root, 'scripts/audit'), { recursive: true });
  copyFileSync(join(AQUI, 'regras.json'), join(root, 'scripts/audit/regras.json'));
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    mkdirSync(dirname(join(root, caminho)), { recursive: true });
    writeFileSync(join(root, caminho), conteudo);
  }
  execFileSync('git', ['add', '-A'], { cwd: root });
  return root;
}
const auditar = (root, args = [], env = {}) => {
  const r = spawnSync(process.execPath, [RUN, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } });
  let findings = [];
  try { findings = JSON.parse(readFileSync(join(root, '.audit/findings.json'), 'utf8')).findings; } catch { /* sem relatório */ }
  return { status: r.status, findings, err: r.stderr };
};

test('tabela com RLS ativado depois da criação NÃO é acusada', () => {
  const root = repo({
    'supabase/migrations/001.sql': 'create table public.b (id int);\nalter table public.b enable row level security;\n',
  });
  assert.equal(auditar(root).findings.filter((f) => f.check === 'tabela-sem-rls').length, 0);
});

test('tabela apagada e recriada sem RLS volta a ser acusada', () => {
  const root = repo({
    'supabase/migrations/001.sql': 'create table public.a (id int);\nalter table public.a enable row level security;\n',
    'supabase/migrations/002.sql': 'drop table public.a;\n',
    'supabase/migrations/003.sql': 'create table public.a (id int);\n',
  });
  assert.ok(auditar(root).findings.some((f) => f.check === 'tabela-sem-rls' && /Tabela a /.test(f.titulo)));
});

test('DISABLE ROW LEVEL SECURITY depois do ENABLE volta a acusar a tabela', () => {
  const root = repo({
    'supabase/migrations/001.sql': 'create table public.c (id int);\nalter table public.c enable row level security;\n',
    'supabase/migrations/002.sql': 'alter table public.c disable row level security;\n',
  });
  assert.ok(auditar(root).findings.some((f) => f.check === 'tabela-sem-rls' && /Tabela c /.test(f.titulo)));
});

test('arquivo com acento no nome é analisado (git sem escapar o caminho)', () => {
  const root = repo({ 'src/ação.ts': 'export const mockDados = [1, 2, 3];\n' });
  const f = auditar(root).findings.find((x) => x.check === 'dado-fabricado');
  assert.ok(f, 'deveria achar o dado fabricado');
  assert.equal(f.arquivo, 'src/ação.ts');
});

test('comentário que descreve o problema antigo NÃO é acusado como dado fabricado', () => {
  const root = repo({
    'src/a.ts': [
      "// Antes: return Math.random() < AMOSTRA; removido em 2026-12 por ser dado inventado.",
      "/* o painel usava mockDados = [1, 2, 3] */",
      "export const AMOSTRA = 0.05;",
      "",
    ].join('\n'),
  });
  assert.equal(auditar(root).findings.filter((f) => f.check === 'dado-fabricado').length, 0);
});

test('Math.random() em código ativo continua acusado', () => {
  const root = repo({ 'src/b.ts': 'export const valor = () => Math.random();\n' });
  assert.ok(auditar(root).findings.some((f) => f.check === 'dado-fabricado' && /Math\.random/.test(f.titulo)));
});

test('"em breve" em comentário é ignorado; como rótulo de interface continua acusado', () => {
  const root = repo({
    'src/c.tsx': [
      "// Antes este botão dizia 'Em breve'. Agora abre o relatório real.",
      "export const A = () => <span>Em breve</span>;",
      "",
    ].join('\n'),
  });
  const marcadores = auditar(root).findings.filter((f) => f.check === 'marcador-obra');
  assert.equal(marcadores.length, 1);
  assert.match(marcadores[0].evidencia, /Em breve/);
});

test('frase temporal "expira em breve" não é promessa de funcionalidade', () => {
  const root = repo({ 'src/d.tsx': "export const aviso = 'Sua sessão irá expirar em breve por inatividade';\n" });
  assert.equal(auditar(root).findings.filter((f) => f.check === 'marcador-obra').length, 0);
});

test('RPC declarada em types.ts numa linha só não é acusada como ausente', () => {
  const root = repo({
    'supabase/migrations/001.sql': 'create or replace function public.apply_job_sort_order(p_order jsonb) returns integer language sql as $$ select 0 $$;\n',
    'src/integrations/supabase/types.ts': [
      'export type Database = {',
      '  public: {',
      '    Functions: {',
      '      apply_job_sort_order: { Args: { p_order: Json }; Returns: number }',
      '    }',
      '  }',
      '}',
      '',
    ].join('\n'),
    'src/use.ts': "export const f = (s) => s.rpc('apply_job_sort_order', { p_order: [] });\n",
  });
  assert.equal(auditar(root).findings.filter((f) => f.check === 'tabela-inexistente').length, 0);
});

test('TODO em comentário continua sendo marcador de obra', () => {
  const root = repo({ 'src/e.ts': '// TODO: ligar ao endpoint real\nexport const e = 1;\n' });
  assert.ok(auditar(root).findings.some((f) => f.check === 'marcador-obra' && /TODO/.test(f.titulo)));
});

test('--baseline recusa congelar achado crítico', () => {
  const root = repo({
    'supabase/migrations/001.sql': 'create table public.t (id int);\ncreate policy p on public.t for insert to authenticated with check (true);\n',
  });
  assert.equal(auditar(root, ['--baseline']).status, 1);
});

test('--estrito sem baseline falha (não pode dar verde sem comparação)', () => {
  const root = repo({ 'src/x.ts': 'export const x = 1;\n' });
  assert.equal(auditar(root, ['--estrito']).status, 2);
});

test('AUDIT_BASELINE apontando para arquivo inexistente falha', () => {
  const root = repo({ 'src/x.ts': 'export const x = 1;\n' });
  assert.equal(auditar(root, [], { AUDIT_BASELINE: join(root, 'nao-existe.json') }).status, 2);
});

test('segredo na mesma linha de OUTRO achado não vaza no relatório', () => {
  const chave = 're_abcdefghijklmnopqrstuvwxyz123456';
  const root = repo({ 'src/a.ts': `export const fakeData = [{ k: '${chave}' }];\n` });
  auditar(root);
  const todo = ['.audit/findings.json', '.audit/relatorio.md', '.audit/fila-para-decisao.md'].map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
  assert.ok(!todo.includes(chave), 'a credencial não pode aparecer em nenhum arquivo de saída');
});

test('--estrito reprova quando uma checagem quebra (regra com regex inválida)', () => {
  const root = repo({ 'src/x.ts': 'export const x = 1;\n' });
  writeFileSync(join(root, 'scripts/audit/regras.json'), JSON.stringify({ regras: [{ id: 'quebrada', titulo: 't', severidade: 'alta', arquivo: 'src/x.ts', deve_conter: ['['], por_que: 'x' }] }));
  auditar(root, ['--baseline']);
  const r = auditar(root, ['--estrito']);
  assert.equal(r.status, 1);
  assert.ok(r.findings.some((f) => f.check === 'regra-de-negocio' && /falhou ao rodar/.test(f.titulo)));
});
