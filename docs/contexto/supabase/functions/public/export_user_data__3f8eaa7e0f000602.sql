CREATE OR REPLACE FUNCTION public.export_user_data(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_chamador uuid := (SELECT auth.uid());
  v_perfil jsonb;
BEGIN
  IF v_chamador IS NULL THEN
    RAISE EXCEPTION 'nao autenticado' USING ERRCODE = '42501';
  END IF;

  IF COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') <> 'aal2' THEN
    RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF NOT app_private.has_role(v_chamador, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'sem permissao para exportar dados pessoais' USING ERRCODE = '42501';
  END IF;

  SELECT to_jsonb(p) INTO v_perfil
    FROM public.profiles p
   WHERE p.id = p_user_id;

  IF v_perfil IS NULL THEN
    RAISE EXCEPTION 'perfil nao encontrado para o usuario informado' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'gerado_em', now(),
    'titular_id', p_user_id,
    'perfil', v_perfil,
    'papeis', COALESCE((
      SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at)
        FROM public.user_roles r
       WHERE r.user_id = p_user_id
    ), '[]'::jsonb),
    'auditoria_de_negocio', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', a.id, 'entidade', a.entity_type, 'entidade_id', a.entity_id,
               'acao', a.action, 'campos_alterados', a.changed_fields,
               'criado_em', a.created_at) ORDER BY a.created_at DESC)
        FROM public.audit_log a
       WHERE a.actor_id = p_user_id
    ), '[]'::jsonb),
    'tentativas_de_login', COALESCE((
      SELECT jsonb_agg(to_jsonb(l) ORDER BY l.created_at DESC)
        FROM public.login_audit l
       WHERE l.user_id = p_user_id
    ), '[]'::jsonb),
    'eventos_de_seguranca', COALESCE((
      SELECT jsonb_agg(to_jsonb(s) ORDER BY s.created_at DESC)
        FROM public.security_events s
       WHERE s.user_id = p_user_id
    ), '[]'::jsonb)
  );
END;
$function$
