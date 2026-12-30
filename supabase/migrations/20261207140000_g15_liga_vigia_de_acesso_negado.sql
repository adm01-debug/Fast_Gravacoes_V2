-- G15 / A.4.48 — `public.log_security_violation()` existe desde 20260514211416
-- e grava em `security_events` (RLS_VIOLATION), mas nunca teve trigger: nao
-- existia, em nenhuma migration, `CREATE TRIGGER ... EXECUTE FUNCTION
-- log_security_violation()`. A tela de eventos de seguranca ficava sem a fonte
-- mais importante dela — tentativa de acesso negado pelo RLS.
--
-- `public.notify_tpm_email()` continua sem chamador: o corpo so tem `RETURN NEW`
-- e o envio real de e-mail de TPM foi feito na edge `tpm-notifications` (N41 +
-- G13). Regra do dono: funcao orfa recebe uso, nao e apagada — por isso nao ha
-- DROP aqui. Funcao de trigger nao e chamavel via RPC; so se tira o EXECUTE
-- que `authenticated`/`anon`/PUBLIC nao precisam ter.

DO $$
BEGIN
  IF to_regprocedure('public.notify_tpm_email()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.notify_tpm_email() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- O vigia grava um evento a cada comando que altera tabela de trilha (papel de
-- usuario e log de auditoria) — ninguem, nem gestor, deveria reescrever essas
-- tabelas. Trigger de STATEMENT: um evento por comando, sem inflar a tabela de
-- eventos com uma linha por registro alterado. Se o log falhar, a escrita
-- original nao quebra por causa dele (excecao engolida com WARNING).
CREATE OR REPLACE FUNCTION public.log_security_violation()
RETURNS TRIGGER AS $$
BEGIN
  BEGIN
    INSERT INTO public.security_events (event_type, description, metadata)
    VALUES (
      'RLS_VIOLATION',
      'Operacao auditada na tabela ' || TG_TABLE_NAME,
      jsonb_build_object('user_id', auth.uid(), 'operation', TG_OP, 'table', TG_TABLE_NAME)
    );
  EXCEPTION WHEN others THEN
    RAISE WARNING 'log_security_violation falhou em %: %', TG_TABLE_NAME, SQLERRM;
  END;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.log_security_violation() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['user_roles', 'audit_log'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('DROP TRIGGER IF EXISTS trg_log_security_violation ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_log_security_violation AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.log_security_violation()',
      t
    );
  END LOOP;
END $$;
