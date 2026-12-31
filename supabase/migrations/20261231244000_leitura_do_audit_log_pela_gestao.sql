-- Ninguem lia public.audit_log: "Deny all changes to audit logs" (20261214150000,
-- A.20.41) e RESTRICTIVE FOR ALL USING (false), e FOR ALL inclui SELECT. A
-- restritiva e combinada com AND, entao anulava as policies de leitura da gestao
-- e as telas de auditoria abriam vazias.
--
-- O bloqueio passa a valer por comando de escrita (INSERT, UPDATE, DELETE). Quem
-- le continua sendo decidido pelas policies permissivas que ja existem. As novas
-- sao criadas antes de a antiga sair, para a escrita nao ficar aberta.

DROP POLICY IF EXISTS "Deny inserts to audit logs" ON public.audit_log;
CREATE POLICY "Deny inserts to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR INSERT
  TO public
  WITH CHECK (false);

DROP POLICY IF EXISTS "Deny updates to audit logs" ON public.audit_log;
CREATE POLICY "Deny updates to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR UPDATE
  TO public
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "Deny deletes to audit logs" ON public.audit_log;
CREATE POLICY "Deny deletes to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR DELETE
  TO public
  USING (false);

DROP POLICY IF EXISTS "Deny all changes to audit logs" ON public.audit_log;

-- TRUNCATE nao passa por INSERT/UPDATE/DELETE e nao existe politica para ele.
-- A "Deny all" cobria esse buraco; ao sair, um gatilho BEFORE TRUNCATE entra no lugar.
DROP POLICY IF EXISTS "Deny truncate to audit logs" ON public.audit_log;

CREATE OR REPLACE FUNCTION public.audit_log_sem_truncate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'A trilha de auditoria nao pode ser apagada em bloco.' USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS tr_audit_log_sem_truncate ON public.audit_log;
CREATE TRIGGER tr_audit_log_sem_truncate
  BEFORE TRUNCATE ON public.audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.audit_log_sem_truncate();
