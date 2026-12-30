import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// N60 (LGPD): a exportacao do titular le dado pessoal de varias tabelas com
// SECURITY DEFINER; as guardas precisam estar na propria funcao.
const sql = readFileSync(
  path.resolve(__dirname, '../../supabase/migrations/20261209172000_n60_exportar_dados_do_titular.sql'),
  'utf8',
);

describe('N60 — export_user_data', () => {
  it('exige sessao, AAL2 e papel admin', () => {
    expect(sql).toContain("'MFA_REQUIRED'");
    expect(sql).toContain("has_role(v_chamador, 'admin'::public.app_role)");
    expect(sql).toMatch(/v_chamador IS NULL/);
  });

  it('fixa o search_path e nao fica exposta a anon/public', () => {
    expect(sql).toMatch(/SET search_path = ''/);
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.export_user_data\(uuid\) FROM public, anon/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.export_user_data\(uuid\) TO authenticated/);
  });

  it('e somente leitura: sem escrita nem tabela nova', () => {
    expect(sql).not.toMatch(/\b(INSERT INTO|UPDATE public|DELETE FROM|CREATE TABLE|DROP TABLE)\b/);
  });
});
