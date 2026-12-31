/**
 * BX-02: o historico do Bitrix24 fica, o acesso sai.
 *
 * Regra do dono (recado 11116): tabela nao se derruba, nem vazia, e as 500
 * linhas de bitrix24_sync_history sao historico. A migration fecha o acesso de
 * tela (REVOKE de anon e authenticated) e marca as tabelas como "historico, sem
 * uso". Este teste falha se alguem voltar a derrubar as tabelas, a apagar
 * registro de role_permissions ou a reabrir o acesso de tela.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const MIGRATION = 'supabase/migrations/20261231270000_bx02_historico_bitrix24_sem_drop.sql';

function ddl(): string {
  return readFileSync(MIGRATION, 'utf8')
    .split('\n')
    .filter((linha) => !linha.trimStart().startsWith('--'))
    .join('\n');
}

const TABELAS = [
  'bitrix24_sync_history',
  'bitrix24_oauth_states',
  'bitrix24_oauth_tokens',
  'bitrix24_field_mappings',
];

describe('BX-02 ? historico do Bitrix24 sem DROP', () => {
  it('nao derruba nenhuma das quatro tabelas', () => {
    const corpo = ddl();
    expect(corpo).not.toMatch(/DROP\s+TABLE/i);
    expect(corpo).not.toMatch(/DROP\s+SCHEMA/i);
    expect(corpo).not.toMatch(/TRUNCATE/i);
  });

  it('nao apaga registro de role_permissions nem de dado', () => {
    const corpo = ddl();
    expect(corpo).not.toMatch(/DELETE\s+FROM/i);
    expect(corpo).not.toContain("'bitrix:read'");
    expect(corpo).not.toContain("'bitrix:sync'");
  });

  it('fecha o acesso de tela das quatro tabelas (anon e authenticated)', () => {
    const corpo = ddl();
    for (const tabela of TABELAS) {
      expect(corpo).toContain(tabela);
    }
    expect(corpo).toMatch(/REVOKE ALL ON TABLE.*FROM anon, authenticated/i);
  });

  it('marca as tabelas como historico, sem uso', () => {
    const corpo = ddl();
    expect(corpo).toMatch(/COMMENT ON TABLE public\.bitrix24_sync_history IS 'historico, sem uso/i);
    expect(corpo).toMatch(/COMMENT ON TABLE public\.bitrix24_oauth_states IS 'historico, sem uso/i);
    expect(corpo).toMatch(/COMMENT ON TABLE public\.bitrix24_oauth_tokens IS 'historico, sem uso/i);
    expect(corpo).toMatch(/COMMENT ON TABLE public\.bitrix24_field_mappings IS 'historico, sem uso/i);
  });

  it('protege cada passo quando a tabela nao existe (to_regclass)', () => {
    expect(ddl()).toMatch(/to_regclass\(/);
  });

  it('o desfazer nao da escrita a anon nem a PUBLIC (recado 11256)', () => {
    const rb = readFileSync(
      'supabase/rollbacks/20261231270000_bx02_historico_bitrix24_sem_drop.sql',
      'utf8',
    );
    const corpo = rb.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
    expect(corpo).not.toMatch(/GRANT\s+ALL\s+ON\s+TABLE.*\bTO\s+.*\b(anon|PUBLIC)\b/i);
    expect(corpo).not.toMatch(/GRANT\s+(INSERT|UPDATE|DELETE|TRUNCATE|ALL)[^;]*\bTO\s+anon\b/i);
    expect(corpo).not.toMatch(/\bTO\s+(anon,\s*)?PUBLIC\b|\bTO\s+.*,\s*PUBLIC\b/i);
    expect(corpo).toMatch(/GRANT SELECT[^;]*\bTO anon\b/i);
  });

  it('nao mexe na rastreabilidade do legado em crm_negocios', () => {
    const corpo = ddl();
    expect(corpo).not.toContain('legado_bitrix_deal_id');
    expect(corpo).not.toMatch(/ALTER TABLE public\.crm_negocios/);
  });
});
