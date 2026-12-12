-- `public.log_security_violation()` gravava em colunas que nao existem.
--
-- A funcao nasceu em 20260514211416 e foi redeclarada em G15
-- (20261207140000_g15_liga_vigia_de_acesso_negado) sempre com o mesmo corpo:
--   INSERT INTO public.security_events (event_type, description, metadata)
-- `security_events` nao tem `description` nem `metadata`; o contrato real e
-- (`event_type`, `severity`, `user_id`, `user_email`, `ip_address`, `user_agent`,
-- `details`, `created_at`). Todo evento caia no `EXCEPTION WHEN others` e virava
-- WARNING, entao o vigia de acesso negado — o trigger que G15 ligou em
-- `user_roles` e `audit_log` — nunca gravou uma linha.
-- O mesmo defeito ja tinha sido corrigido na edge `health-monitor` (etapa 213);
-- aqui ficou.
--
-- `security_events.user_id` tem FK para `auth.users`, entao um token vivo de
-- usuario ja excluido (ou um `sub` fora do `auth`) derrubava o INSERT e o evento
-- caia no mesmo `EXCEPTION`. O `user_id` agora so e gravado quando o usuario
-- existe; o `sub` bruto vai sempre em `details`.
--
-- Verificado em base limpa (434 migrations de `origin/main` + esta): UPDATE em
-- `user_roles` que nao atinge linha nenhuma dispara o trigger e passa a gravar
-- o evento, sem WARNING.
CREATE OR REPLACE FUNCTION public.log_security_violation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  BEGIN
    INSERT INTO public.security_events (event_type, severity, user_id, details)
    VALUES (
      'RLS_VIOLATION',
      'high',
      CASE WHEN EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_uid) THEN v_uid END,
      jsonb_build_object(
        'operation', TG_OP,
        'table', TG_TABLE_NAME,
        'role', auth.role(),
        'user_id', v_uid
      )
    );
  EXCEPTION WHEN others THEN
    -- O vigia nunca pode derrubar a escrita que ele audita.
    RAISE WARNING 'log_security_violation falhou em %: %', TG_TABLE_NAME, SQLERRM;
  END;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.log_security_violation() FROM PUBLIC, anon, authenticated;