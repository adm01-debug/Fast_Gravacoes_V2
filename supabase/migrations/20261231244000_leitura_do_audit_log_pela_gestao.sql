-- Ninguem lia public.audit_log: "Deny all changes to audit logs" (20261214150000,
-- A.20.41) e RESTRICTIVE FOR ALL USING (false), e FOR ALL inclui SELECT. A
-- restritiva e combinada com AND, entao anulava as policies de leitura da gestao
-- e as telas de auditoria abriam vazias.
--
-- O bloqueio passa a valer por comando de escrita (INSERT, UPDATE, DELETE). Quem
-- le continua sendo decidido pelas policies permissivas que ja existem. As novas
-- sao criadas antes de a antiga sair, para a escrita nao ficar aberta.
--
-- Sem isso a trilha reabria: a permissiva "Staff grava audit_log" (FOR ALL,
-- USING is_staff()) existe em producao e so era anulada pela restritiva. Medido
-- em 31/12/2026: audit_log tem as duas lado a lado. Apagar a restritiva deixaria
-- qualquer staff inserir linha falsa e apagar rastro. Por isso ela sai aqui.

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

-- A permissiva que escrevia a trilha sai: quem grava e o gatilho, nao a sessao.
DROP POLICY IF EXISTS "Staff grava audit_log" ON public.audit_log;

DROP POLICY IF EXISTS "Deny all changes to audit logs" ON public.audit_log;
