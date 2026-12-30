import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// E152: a "equipe grava" em lote (20261206190000) abriu trilhas e integracoes, e podia voltar do
// mesmo jeito. Este teste olha a migration que fechou e todas as que vierem depois dela.
const PASTA = resolve(process.cwd(), 'supabase/migrations');
const FECHA = '20261231235600_regras_de_acesso_de_integracoes_e_trilhas.sql';
const ler = (nome: string) => readFileSync(resolve(PASTA, nome), 'utf8').replace(/--.*$/gm, '');

describe('regras de acesso de integracoes e trilhas', () => {
  const sql = ler(FECHA);

  it.each(['audit_log', 'backup_logs', 'webhook_endpoints', 'webhook_deliveries', 'sync_agendamentos'])('tira a regra larga de %s', (tabela) => {
    expect(sql).toContain(`DROP POLICY IF EXISTS "Staff grava ${tabela}" ON public.${tabela}`);
  });

  it('operador nao agenda nem cadastra integracao', () => {
    expect(sql).not.toMatch(/(USING|WITH CHECK)[^;]*has_any_active_role/);
    expect(sql.match(/not public\.is_staff\(\)/gi)).toHaveLength(2);
    expect(sql).not.toMatch(/GRANT SELECT[^;]*segredo/);
  });

  it('nenhuma migration posterior reabre a escrita', () => {
    const reabre =
      // RESTRICTIVE ... WITH CHECK (false) e travar, nao abrir: a criacao de proibicao
      // (20261231244000) existe justamente para o INSERT seguir fechado com o SELECT liberado.
      /(CREATE POLICY (?!"(?:Deny|Bloqueia|Proibe))[^;]*? ON \s+(?:public\.)?(?:audit_log|backup_logs|webhook_deliveries|sync_agendamentos)\b[^;]*? FOR \s+(?:ALL|INSERT|UPDATE|DELETE))|(GRANT [^;]*?(?:ALL|INSERT|UPDATE|DELETE)[^;]*? ON \s+(?:TABLE\s+)?(?:public\.)?(?:audit_log|backup_logs|webhook_deliveries|sync_agendamentos)\b[^;]*? TO \s+[^;]*?authenticated)/ix;
    const achados = readdirSync(PASTA).filter((f) => f.endsWith('.sql') && f > FECHA && reabre.test(ler(f)));
    expect(achados).toEqual([]);
  });
});
