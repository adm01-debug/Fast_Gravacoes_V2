import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import path from 'path';

// Trava a migration 20261223090000_revoga_exec_sql_de_authenticated:
// public.exec_sql(text) e SECURITY DEFINER (owner postgres) e roda SQL
// arbitrario por fora de RLS/RBAC. O grant de EXECUTE para `authenticated`
// ja foi revogado uma vez (20260905120000) e VOLTOU — qualquer usuario
// logado passa a executar SQL livre via /rest/v1/rpc/exec_sql.
//
// Fonte de verdade: docs/contexto/supabase/snapshot.json na branch
// `contexto` (migration no repo e historico, nao estado). O snapshot nao
// existe no working tree da main, entao o teste le a branch remota com
// `git show`; onde ela nao foi buscada (CI com checkout raso, clone novo),
// nao ha o que verificar e o teste e pulado.
//
// A cobranca so comeca DEPOIS que a revogacao chega em producao: enquanto a
// 20261223090000 nao constar em migrations.md (= aplicada), o grant ainda
// existe e o teste e pulado. Sem isso o gate ficaria vermelho exatamente
// enquanto a correcao espera merge, impedindo o merge que a corrige.

const root = path.resolve(__dirname, '../..');
const CAMINHO = 'origin/contexto:docs/contexto/supabase/snapshot.json';
const CAMINHO_MIGRATIONS = 'origin/contexto:docs/contexto/supabase/migrations.md';
const VERSAO_REVOGACAO = '20261223090000';

interface FuncaoSnapshot {
  schema?: string;
  name?: string;
  args?: string;
  execute_api_roles?: string | null;
  execute_public?: boolean;
}

function lerDaBranchContexto(caminho: string): string | null {
  try {
    return execFileSync('git', ['show', caminho], {
      cwd: root,
      encoding: 'utf-8',
      maxBuffer: 256 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

function lerSnapshot(): { db?: { functions?: FuncaoSnapshot[] } } | null {
  const bruto = lerDaBranchContexto(CAMINHO);
  if (!bruto) return null;
  try {
    return JSON.parse(bruto);
  } catch {
    return null;
  }
}

const migrations = lerDaBranchContexto(CAMINHO_MIGRATIONS);
const revogacaoAplicada = migrations?.includes(`| ${VERSAO_REVOGACAO} |`) ?? false;

const snapshot = revogacaoAplicada ? lerSnapshot() : null;
const suite = snapshot ? describe : describe.skip;

suite('exec_sql fora do alcance de authenticated', () => {
  it('nao concede EXECUTE a authenticated, anon nem PUBLIC', () => {
    const funcoes = snapshot?.db?.functions ?? [];
    const execSql = funcoes.filter(
      (f) => f.schema === 'public' && f.name === 'exec_sql',
    );

    // Em banco sem o helper do Supabase-MCP a funcao nao existe: nada a cobrar.
    if (execSql.length === 0) return;

    for (const fn of execSql) {
      const papeis = (fn.execute_api_roles ?? '')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);

      expect(
        papeis,
        `exec_sql(${fn.args ?? ''}) voltou a ter EXECUTE para um papel da API: ` +
          `"${fn.execute_api_roles}". Qualquer usuario logado roda SQL arbitrario ` +
          'por fora de RLS. Reaplique o REVOKE (supabase/migrations/' +
          '20261223090000_revoga_exec_sql_de_authenticated.sql).',
      ).not.toContain('authenticated');
      expect(papeis).not.toContain('anon');
      expect(fn.execute_public).toBe(false);
    }
  });
});
