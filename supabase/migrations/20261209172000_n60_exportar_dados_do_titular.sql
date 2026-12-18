-- ---------------------------------------------------------------------------
-- N60 (LGPD, art. 18 II e V) — nao existia como atender um pedido de acesso ou
-- de portabilidade: docs/operacoes/LGPD.md mandava rodar SELECT a mao no banco.
-- O export JSON de Configuracoes -> Backup exporta a base inteira e nao serve
-- para titular.
--
-- export_user_data(uuid) devolve, num unico JSON, o que o sistema guarda sobre
-- UMA pessoa: perfil, vinculos de papel e as trilhas que a identificam
-- (auditoria de negocio, tentativas de login e eventos de seguranca).
-- Somente leitura, nenhuma tabela nova (sem DDL de tabela => sem RLS nova).
--
-- Guardas iguais as de anonymize_user (A.17.42): sessao AAL2 e papel admin.
-- Pode ser pedida sobre si mesmo (o titular tem direito ao proprio dado).
-- Reverter = DROP FUNCTION public.export_user_data(uuid).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.export_user_data(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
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
$$;

COMMENT ON FUNCTION public.export_user_data(uuid) IS
  'N60 (LGPD): exporta em JSON os dados pessoais de um titular (perfil, papeis, auditoria, logins, eventos de seguranca). Somente leitura. Exige admin e AAL2.';

REVOKE ALL ON FUNCTION public.export_user_data(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.export_user_data(uuid) TO authenticated;
