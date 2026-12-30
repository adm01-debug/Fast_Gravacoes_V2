/**
 * BX-02: a estrutura morta do Bitrix24 sai do banco.
 *
 * A BX-01 tirou o Bitrix do caminho vivo, mas as quatro tabelas `bitrix24_*`
 * e as permissoes `bitrix:read`/`bitrix:sync` ficaram. Se alguem reintroduzir
 * uma delas (ou um `GRANT` de permissao bitrix), o sistema volta a prometer
 * uma integracao que nao existe — e a proxima pessoa a ler o banco acha que
 * ainda ha sincronizacao ativa.
 *
 * O teste le SO o DDL e falha se a derrubada sumir.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const MIGRATION = 'supabase/migrations/20261231220000_bx02_derruba_estrutura_do_bitrix24.sql';

const sql = () => readFileSync(MIGRATION, 'utf8');

/** Só o DDL: o cabecalho cita 'bitrix24' de proposito, no inventario. */
function ddl(): string {
  const texto = sql();
  const corte = texto.indexOf('-- ============================================================================\n\n-- 1.');
  const corpo = corte >= 0 ? texto.slice(corte) : texto;
  return corpo
    .split('\n')
    .filter((linha) => !linha.trimStart().startsWith('--'))
    .join('\n');
}

describe('BX-02 — derruba a estrutura morta do Bitrix24', () => {
  it('derruba as quatro tabelas legadas', () => {
    const corpo = ddl();
    for (const tabela of [
      'bitrix24_sync_history',
      'bitrix24_oauth_states',
      'bitrix24_oauth_tokens',
      'bitrix24_field_mappings',
    ]) {
      expect(corpo).toContain(`DROP TABLE IF EXISTS public.${tabela}`);
    }
  });

  it('apaga as permissoes orfas bitrix:read e bitrix:sync', () => {
    const corpo = ddl();
    expect(corpo).toContain("'bitrix:read'");
    expect(corpo).toContain("'bitrix:sync'");
    expect(corpo).toMatch(/DELETE FROM public\.role_permissions/);
  });

  it('protege a remocao de role_permissions quando a tabela nao existe', () => {
    expect(ddl()).toMatch(/to_regclass\('public\.role_permissions'\) IS NOT NULL/);
  });

  it('nao mexe na rastreabilidade do legado em crm_negocios', () => {
    const corpo = ddl();
    expect(corpo).not.toContain('legado_bitrix_deal_id');
    expect(corpo).not.toMatch(/DROP TABLE IF EXISTS public\.crm_negocios/);
    expect(corpo).not.toMatch(/ALTER TABLE public\.crm_negocios/);
  });

  it('e idempotente: todo DROP usa IF EXISTS', () => {
    const drops = ddl().match(/DROP TABLE[^;]*;/g) ?? [];
    expect(drops.length).toBe(4);
    for (const drop of drops) expect(drop).toContain('IF EXISTS');
  });
});