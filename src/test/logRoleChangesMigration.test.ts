import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * A.20.81 (A1338) — `log_role_changes()` e o gatilho `tr_audit_role_changes`
 * existiam so em producao. Num banco recriado do zero, mudar papel de usuario
 * nao gerava registro em audit_log e nada falhava: a trilha de auditoria de
 * papeis sumia em silencio.
 */
const MIGRATION = 'supabase/migrations/20261221100000_a2081_log_role_changes_versionada.sql';

const sql = (): string => readFileSync(resolve(process.cwd(), MIGRATION), 'utf8');

describe('A.20.81: log_role_changes e tr_audit_role_changes versionados', () => {
  it('define a funcao de gatilho com o corpo lido de producao', () => {
    const corpo = sql();
    expect(corpo).toContain('CREATE OR REPLACE FUNCTION public.log_role_changes()');
    expect(corpo).toContain('RETURNS trigger');
    expect(corpo).toContain('SECURITY DEFINER');
    expect(corpo).toContain("SET search_path TO 'public'");
    expect(corpo).toContain("CASE WHEN TG_OP = 'INSERT' THEN 'CREATE' ELSE 'UPDATE' END");
    expect(corpo).toContain('INSERT INTO public.audit_log');
    expect(corpo).toContain('RETURN NEW;');
  });

  it('cria o gatilho de forma guardada, sem duplicar nem remover', () => {
    const corpo = sql();
    expect(corpo).toContain("t.tgname = 'tr_audit_role_changes'");
    expect(corpo).toContain("t.tgrelid = 'public.user_roles'::regclass");
    expect(corpo).toContain('AFTER INSERT OR UPDATE ON public.user_roles');
    expect(corpo).toContain('FOR EACH ROW EXECUTE FUNCTION public.log_role_changes()');
    expect(corpo).not.toContain('DROP TRIGGER');
    expect(corpo).not.toContain('DROP FUNCTION');
  });

  it('mantem o ACL de producao: anon/PUBLIC fora, authenticated e service_role dentro', () => {
    const corpo = sql();
    expect(corpo).toContain('REVOKE ALL ON FUNCTION public.log_role_changes() FROM PUBLIC, anon;');
    expect(corpo).toContain('GRANT EXECUTE ON FUNCTION public.log_role_changes() TO authenticated, service_role;');
  });
});
