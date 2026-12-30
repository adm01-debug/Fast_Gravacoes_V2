-- #165 (dossie d06): "Excluir usuario" mostrava sucesso sem apagar nada.
--
-- UserManagement.tsx fazia supabase.from('profiles').delete().eq('id', ...) e,
-- como nao existe policy de DELETE em profiles e o PostgREST nao devolve erro
-- para "zero linhas afetadas", o usuario via "Usuario removido com sucesso"
-- e o acesso continuava valendo.
--
-- Apagar o perfil tambem estaria errado: jobs, apontamentos e auditoria
-- apontam para profiles.id e o vinculo com o historico de producao se perde.
-- A coluna que sempre existiu para isso e user_roles.is_active (migration
-- 20251214122305), e app_private.has_role ja a respeita -- vinculo inativo
-- nao concede permissao e todas as policies do sistema passam por has_role.
--
-- Correcao: funcao atomica que desativa TODOS os vinculos da pessoa. O login
-- continua existindo no Auth, mas sem papel ativo nenhuma policy libera leitura
-- ou escrita, entao a conta fica sem acesso e o historico fica intacto.

CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

COMMENT ON FUNCTION public.deactivate_user(uuid) IS
  '#165: desativa todos os vinculos (user_roles.is_active = false) de um usuario. Exige AAL2 e papel elevado; nunca o proprio usuario nem admin de outro papel.';

REVOKE ALL ON FUNCTION public.deactivate_user(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.deactivate_user(uuid) TO authenticated;
