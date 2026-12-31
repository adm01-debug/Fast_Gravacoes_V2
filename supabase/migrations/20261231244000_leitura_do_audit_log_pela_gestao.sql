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

-- TRUNCATE nao e INSERT/UPDATE/DELETE: as tres restritivas acima nao o cobrem.
-- A "Deny all" sai, mas o bloqueio de TRUNCATE entra no lugar dela.
DROP POLICY IF EXISTS "Deny truncate to audit logs" ON public.audit_log;
CREATE POLICY "Deny truncate to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR TRUNCATE
  TO public
  USING (false);
