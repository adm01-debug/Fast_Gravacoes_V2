import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * `tr_audit_role_changes` era AFTER INSERT OR UPDATE: apagar um vinculo de papel
 * nao deixava registro em audit_log.
 */
const MIGRATION = 'supabase/migrations/20261231242000_auditar_exclusao_de_papel.sql';

const sql = (): string => readFileSync(resolve(process.cwd(), MIGRATION), 'utf8');

describe('exclusao de papel entra na auditoria', () => {
  it('o gatilho passa a cobrir DELETE, sem perder INSERT e UPDATE', () => {
    const corpo = sql().replace(/\s+/g, ' ');
    expect(corpo).toContain('DROP TRIGGER IF EXISTS tr_audit_role_changes ON public.user_roles;');
    expect(corpo).toContain(
      'CREATE TRIGGER tr_audit_role_changes AFTER INSERT OR UPDATE OR DELETE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.log_role_changes();',
    );
  });

  it('no DELETE grava o usuario afetado e a linha apagada', () => {
    const corpo = sql();
    expect(corpo).toContain("CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END::text");
    expect(corpo).toContain("CASE TG_OP WHEN 'INSERT' THEN 'CREATE' ELSE TG_OP END");
    expect(corpo).toContain("CASE WHEN TG_OP <> 'INSERT' THEN row_to_json(OLD)::jsonb ELSE NULL END");
    expect(corpo).toContain("CASE WHEN TG_OP <> 'DELETE' THEN row_to_json(NEW)::jsonb ELSE NULL END");
  });

  it('mantem SECURITY DEFINER, search_path e grants', () => {
    const corpo = sql();
    expect(corpo).toContain('SECURITY DEFINER');
    expect(corpo).toContain("SET search_path TO 'public'");
    expect(corpo).toContain('REVOKE ALL ON FUNCTION public.log_role_changes() FROM PUBLIC, anon;');
    expect(corpo).toContain('GRANT EXECUTE ON FUNCTION public.log_role_changes() TO authenticated, service_role;');
    expect(corpo).not.toContain('DROP FUNCTION');
  });
});
