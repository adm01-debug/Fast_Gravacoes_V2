/**
 * Trava o tratamento das funcoes SQL que eram "mortas" e ficaram expostas a
 * visitante sem login (supabase/migrations/20261206110100_remover_funcoes_sql_mortas.sql).
 *
 * Em Postgres, CREATE FUNCTION concede EXECUTE a PUBLIC (inclui `anon`). Quatro
 * funcoes de public nasceram antes de 20260905120000_revoke_exec_sql_public_access.sql
 * e ficaram chamaveis por /rest/v1/rpc/<nome> com a anon key.
 *
 * Regra do dono: funcao orfa recebe uso, nao e apagada. Hoje todas tem uso
 * (notificacao TPM, ranking N36, SLA da embalagem). O que se trava aqui:
 *   1. nenhuma migration apaga essas funcoes (DROP FUNCTION);
 *   2. alguma migration revoga EXECUTE de PUBLIC e anon delas;
 *   3. nenhuma migration fora do historico concede EXECUTE a PUBLIC/anon.
 *
 * `deploy.yml` usa `supabase db push --include-all`: por isso a trava varre TODOS
 * os arquivos, nao so "a ultima por nome". A isencao e o trecho historico ja
 * aplicado em producao, fixado por hash.
 */
import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

const NOMES_VIGIADOS = [
  'check_tpm_schedules_notifications',
  'process_tpm_notifications_cron',
  'refresh_operator_rankings',
  'packaging_task_sla_status',
];

/** Roles de visitante: nunca podem executar nenhuma das quatro. */
const ROLES_PROIBIDOS = ['public', 'anon'];

/** GRANT historico (ja aplicado em producao e revertido por esta migration), fixado por hash. */
const GRANTS_HISTORICOS = new Map<string, string>([
  [
    '20260512213230_3372d43f-d27b-4c27-97eb-766465a5b053.sql:refresh_operator_rankings',
    '08d6fee9eaffa1c262dfc2960013e71666530799e1462cc425c8e80d56cb6322',
  ],
  [
    '20260723150259_923812ba-b026-4f9e-b063-588d1a82aac0.sql:packaging_task_sla_status',
    '0e7c4e6ef2d65d1559e16883699d16d5ea54d8c1942a2883148365b9c37b55dd',
  ],
]);

function read(file: string): string {
  return (
    readFileSync(path.join(migrationsDir, file), 'utf8')
      // Comentario fora: um `-- GRANT EXECUTE` em texto explicativo nao e codigo.
      .replace(/--[^\n]*/g, '')
      // Aspa dupla so cerca identificador em Postgres.
      .replace(/"([a-z_][a-z0-9_]*)"/gi, '$1')
  );
}

const normaliza = (s: string) => s.replace(/\s+/g, ' ').trim();
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const sqlDeTodas = files.map((file) => ({ file, sql: read(file) }));

describe('funcoes SQL antes "mortas" (estado vigente das migrations)', () => {
  it('nenhuma migration apaga as funcoes, que agora tem uso', () => {
    const infratores: string[] = [];
    for (const { file, sql } of sqlDeTodas) {
      // Historico ja aplicado em producao: a g16b (20261209090000) recria as funcoes que ele apagou.
      if (file === '20261207150000_g16_remove_funcoes_tpm_vazias.sql') continue;
      for (const nome of NOMES_VIGIADOS) {
        if (new RegExp(`DROP\\s+FUNCTION\\s+(?:IF\\s+EXISTS\\s+)?(?:public\\.)?${nome}\\b`, 'i').test(sql)) {
          infratores.push(`${file}: DROP FUNCTION ${nome}`);
        }
      }
    }
    expect(infratores).toEqual([]);
  });

  it('alguma migration revoga EXECUTE de PUBLIC e anon das quatro funcoes', () => {
    const alvo = sqlDeTodas.find(({ sql }) =>
      NOMES_VIGIADOS.every((n) => sql.includes(`'${n}'`)) &&
      /REVOKE\s+EXECUTE\s+ON\s+FUNCTION\s+%s\s+FROM\s+PUBLIC\s*,\s*anon/i.test(sql),
    );
    expect(alvo, 'nenhuma migration revoga EXECUTE de PUBLIC/anon das quatro').toBeDefined();
  });

  it('nenhuma migration fora do historico concede EXECUTE a PUBLIC/anon', () => {
    const infratores: string[] = [];
    for (const { file, sql } of sqlDeTodas) {
      const re = /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\(([^)]*)\)\s*TO\s+([^;]+);/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(sql)) !== null) {
        const nome = m[1].toLowerCase();
        if (!NOMES_VIGIADOS.includes(nome)) continue;
        const roles = m[3].toLowerCase().split(',').map((r) => r.trim());
        if (!roles.some((r) => ROLES_PROIBIDOS.includes(r))) continue;
        const fixado = GRANTS_HISTORICOS.get(`${file}:${nome}`);
        if (fixado && fixado === sha256(normaliza(m[0]))) continue;
        infratores.push(`${file}: ${normaliza(m[0])}`);
      }
    }
    expect(infratores).toEqual([]);
  });
});
