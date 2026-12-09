CREATE OR REPLACE FUNCTION public.anonymize_user(p_user_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
