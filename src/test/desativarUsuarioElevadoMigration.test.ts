import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * `deactivate_user` so protegia o admin: coordinator e manager desativavam
 * outros coordinators e managers, contornando a regra de user_roles de que
 * gestor so mexe em vinculo 'operator'.
 */
const MIGRATION = 'supabase/migrations/20261231241000_desativar_usuario_elevado_so_por_admin.sql';

const sql = (): string => readFileSync(resolve(process.cwd(), MIGRATION), 'utf8');

describe('deactivate_user: vinculo elevado so por admin', () => {
  it('recusa quem nao e admin quando o alvo tem vinculo ativo diferente de operator', () => {
    const corpo = sql().replace(/\s+/g, ' ');
    expect(corpo).toContain(
      "IF NOT app_private.has_role(v_chamador, 'admin'::app_role) AND EXISTS ( SELECT 1 FROM public.user_roles WHERE user_id = p_user_id AND is_active AND role <> 'operator'::app_role ) THEN",
    );
    expect(corpo).toContain('sem permissao para desativar um gerente ou coordenador');
    expect(corpo.indexOf('um gerente ou coordenador')).toBeLessThan(
      corpo.indexOf('UPDATE public.user_roles'),
    );
  });

  it('mantem assinatura, SECURITY DEFINER, search_path, grants e as guardas anteriores', () => {
    const corpo = sql();
    expect(corpo).toContain('CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)');
    expect(corpo).toContain('RETURNS integer');
    expect(corpo).toContain('SECURITY DEFINER');
    expect(corpo).toContain('SET search_path = public');
    expect(corpo).toContain('MFA_REQUIRED');
    expect(corpo).toContain('nao e possivel desativar o proprio usuario');
    expect(corpo).toContain('sem permissao para desativar um administrador');
    expect(corpo).toContain('REVOKE ALL ON FUNCTION public.deactivate_user(uuid) FROM public, anon;');
    expect(corpo).toContain('GRANT EXECUTE ON FUNCTION public.deactivate_user(uuid) TO authenticated;');
  });
});
