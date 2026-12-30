import { describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Lints do catálogo do banco (docs/contexto/supabase/lints.md):
 *
 *   * 7x `fk_without_index` — DELETE/UPDATE na tabela pai varre a filha inteira;
 *     seis apontam para `auth.users`, ou seja, anonimizar/desativar usuário.
 *   * grants de `cadastros_espelho` e `cadastros_espelho_fontes` divergiram do
 *     que a G20 declarou (authenticated ganhou INSERT/UPDATE/DELETE/TRUNCATE em
 *     um espelho que a propria migration diz nao ser editavel pela aplicacao).
 */
const MIGRATION =
  'supabase/migrations/20261217022500_lints_indices_de_fk_e_grants_do_espelho.sql';

const sql = (): string => readFileSync(resolve(process.cwd(), MIGRATION), 'utf8');

/** So o DDL: o cabecalho explica por que nao ha CONCURRENTLY. */
const ddl = (): string => sql().slice(sql().indexOf('BEGIN;'));

const FKS: [string, string][] = [
  ['autonomous_checklist_templates', 'created_by'],
  ['autonomous_maintenance_checks', 'template_id'],
  ['inventory_items', 'deactivated_by'],
  ['maintenance_sensor_readings', 'recorded_by'],
  ['production_lots', 'deleted_by'],
  ['production_lots', 'updated_by'],
  ['shipments', 'archived_by'],
];

describe('indices das FKs sem indice', () => {
  it.each(FKS)('cria indice em %s(%s)', (tabela, coluna) => {
    const corpo = sql();
    expect(corpo).toContain(`create index if not exists idx_${tabela}_${coluna}`);
    expect(corpo).toContain(`on public.${tabela} (${coluna});`);
  });

  it('cobre as sete FKs apontadas pelo lint, nem uma a mais', () => {
    const criados = sql().match(/create index if not exists/g) ?? [];
    expect(criados).toHaveLength(FKS.length);
  });

  it('nao usa CONCURRENTLY: a migration roda em transacao', () => {
    expect(ddl().toLowerCase()).not.toContain('concurrently');
  });
});

describe('grants do espelho de cadastros', () => {
  it('tira escrita de authenticated nas duas tabelas', () => {
    const corpo = sql();
    expect(corpo).toContain(
      'revoke insert, update, delete, truncate on public.cadastros_espelho from authenticated;',
    );
    expect(corpo).toContain(
      'revoke select, insert, update, delete, truncate on public.cadastros_espelho_fontes from authenticated;',
    );
  });

  it('mantem a leitura do espelho que a tela usa', () => {
    expect(sql()).toContain('grant select on public.cadastros_espelho to authenticated;');
  });

  it('mantem a escrita da edge (service_role)', () => {
    const corpo = sql();
    expect(corpo).toContain(
      'grant select, insert, update, delete on public.cadastros_espelho to service_role;',
    );
    expect(corpo).toContain(
      'grant select, insert, update, delete on public.cadastros_espelho_fontes to service_role;',
    );
  });

  it('nenhuma tela escreve nessas tabelas (motivo de poder revogar)', () => {
    const achados = execSync(
      'grep -rln "cadastros_espelho" src/ || true',
      { encoding: 'utf8' },
    )
      .split('\n')
      .filter((l) => l && !l.includes('integrations/supabase/types.ts') && !l.includes('src/test/'));
    // So o comentario em useLogistics.ts e o painel, que le por RPC.
    for (const arquivo of achados) {
      const conteudo = readFileSync(resolve(process.cwd(), arquivo), 'utf8');
      expect(conteudo).not.toMatch(/from\(["'`]cadastros_espelho/);
    }
  });
});
