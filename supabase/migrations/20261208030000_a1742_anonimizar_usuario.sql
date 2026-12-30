-- ---------------------------------------------------------------------------
-- A.17.42 (LGPD) — a tela de usuarios so sabia DESATIVAR o acesso
-- (`deactivate_user`, #165). Desativar tira o acesso, mas nome, telefone e foto
-- continuam na tabela `profiles` para sempre: nao existe caminho no sistema
-- para atender um pedido de eliminacao de dados pessoais.
--
-- Apagar a linha de `profiles` nao serve: `jobs`, apontamentos, auditoria e
-- trilhas referenciam `profiles.id`, e o historico de producao (que tem guarda
-- fiscal) se perde. A eliminacao aqui e ANONIMIZACAO: os dados pessoais viram
-- marcador neutro, o id permanece e o historico continua integro.
--
-- O login em `auth.users` nao e tocado por esta funcao (a API de Auth exige a
-- service_role). Depois de anonimizar, o acesso ja esta cortado por
-- `user_roles.is_active = false`; a remocao definitiva da conta no Auth e feita
-- pela area administrativa do Supabase.
--
-- Guardas iguais as de `deactivate_user`: sessao AAL2, nunca o proprio usuario,
-- e so `admin` anonimiza (acao irreversivel, diferente de desativar).
-- Reverter = DROP FUNCTION public.anonymize_user(uuid).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.anonymize_user(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_chamador uuid := (SELECT auth.uid());
  v_perfis integer;
  v_vinculos integer;
BEGIN
  IF v_chamador IS NULL THEN
    RAISE EXCEPTION 'nao autenticado' USING ERRCODE = '42501';
  END IF;

  IF COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') <> 'aal2' THEN
    RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_user_id = v_chamador THEN
    RAISE EXCEPTION 'nao e possivel anonimizar o proprio usuario' USING ERRCODE = '42501';
  END IF;

  IF NOT app_private.has_role(v_chamador, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'sem permissao para anonimizar dados pessoais' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profiles
     SET full_name = 'Usuario anonimizado (LGPD)',
         phone = NULL,
         avatar_url = NULL,
         updated_at = now()
   WHERE id = p_user_id;

  GET DIAGNOSTICS v_perfis = ROW_COUNT;

  IF v_perfis = 0 THEN
    RAISE EXCEPTION 'perfil nao encontrado para o usuario informado' USING ERRCODE = 'P0002';
  END IF;

  -- Anonimizar implica perder o acesso: mantem o invariante de quem tem dado
  -- pessoal apagado nao continuar entrando no sistema.
  UPDATE public.user_roles
     SET is_active = false
   WHERE user_id = p_user_id
     AND is_active = true;

  GET DIAGNOSTICS v_vinculos = ROW_COUNT;

  RETURN v_vinculos;
END;
$$;

COMMENT ON FUNCTION public.anonymize_user(uuid) IS
  'A.17.42 (LGPD): troca os dados pessoais de profiles por marcador neutro, preserva o historico e corta o acesso (user_roles.is_active = false). Exige admin e AAL2; nunca o proprio usuario.';

REVOKE ALL ON FUNCTION public.anonymize_user(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.anonymize_user(uuid) TO authenticated;
