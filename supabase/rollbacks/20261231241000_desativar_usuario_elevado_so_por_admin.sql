-- VOLTA de 20261231241000_desativar_usuario_elevado_so_por_admin.sql
--
-- Devolve public.deactivate_user(uuid) ao texto que esta em producao hoje
-- (pg_get_functiondef medido em 31/12/2026), sem a trava de papel do alvo.
--
-- Cuidado conhecido desta volta: sem a trava, coordinator e manager voltam a poder
-- desativar outro coordinator/manager. E o comportamento de hoje, nao uma melhoria.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_chamador uuid := (SELECT auth.uid());
  v_afetados integer;
BEGIN
  IF v_chamador IS NULL THEN
    RAISE EXCEPTION 'nao autenticado' USING ERRCODE = '42501';
  END IF;

  -- Mesma exigencia de MFA das demais escritas em user_roles.
  IF COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') <> 'aal2' THEN
    RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE = '42501';
  END IF;

  -- Nao da para desativar a propria conta: trancaria o gestor fora e, com uma
  -- unica pessoa administrativa, ninguem conseguiria reverter.
  IF p_user_id = v_chamador THEN
    RAISE EXCEPTION 'nao e possivel desativar o proprio usuario' USING ERRCODE = '42501';
  END IF;

  -- Ninguem desativa admin, a nao ser outro admin. Coordinator/manager
  -- desativariam o chefe e a regra de escalada caia por terra.
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = p_user_id AND role = 'admin')
     AND NOT app_private.has_role(v_chamador, 'admin'::app_role) THEN
    RAISE EXCEPTION 'sem permissao para desativar um administrador' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    app_private.has_role(v_chamador, 'admin'::app_role)
    OR app_private.has_role(v_chamador, 'coordinator'::app_role)
    OR app_private.has_role(v_chamador, 'manager'::app_role)
  ) THEN
    RAISE EXCEPTION 'sem permissao para desativar usuarios' USING ERRCODE = '42501';
  END IF;

  UPDATE public.user_roles
     SET is_active = false
   WHERE user_id = p_user_id
     AND is_active = true;

  GET DIAGNOSTICS v_afetados = ROW_COUNT;

  -- Zero vinculos ativos significa que o clique nao mudou nada (usuario ja
  -- desativado ou sem papel). Devolver sucesso aqui seria repetir o bug.
  IF v_afetados = 0 THEN
    RAISE EXCEPTION 'usuario nao possui vinculo ativo para desativar' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_afetados;
END;
$function$
;

REVOKE ALL ON FUNCTION public.deactivate_user(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.deactivate_user(uuid) TO authenticated;

COMMIT;
