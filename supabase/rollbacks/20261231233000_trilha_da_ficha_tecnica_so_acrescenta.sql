-- Volta da 20261231233000: repoe a trilha da ficha tecnica como a base a deixou
-- (politica so de inclusao com autor = usuario logado, gatilho que recusa alterar/apagar,
-- e sem UPDATE/DELETE para quem esta logado). Fica fora de supabase/migrations.
\set ON_ERROR_STOP on
BEGIN;
DROP POLICY IF EXISTS "Staff grava technical_sheet_audit_logs" ON public.technical_sheet_audit_logs;
DROP POLICY IF EXISTS "Staff insere technical_sheet_audit_logs" ON public.technical_sheet_audit_logs;
CREATE POLICY "Staff insere technical_sheet_audit_logs"
  ON public.technical_sheet_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_staff() AND user_id = (SELECT auth.uid()));
REVOKE UPDATE, DELETE, TRUNCATE ON public.technical_sheet_audit_logs FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.trilha_so_acrescenta()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION '% so aceita registro novo: nao se altera nem se apaga (registro %)', TG_TABLE_NAME, OLD.id
    USING ERRCODE = '42501';
END;
$function$;
REVOKE ALL ON FUNCTION public.trilha_so_acrescenta() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS technical_sheet_audit_logs_so_acrescenta ON public.technical_sheet_audit_logs;
CREATE TRIGGER technical_sheet_audit_logs_so_acrescenta
  BEFORE UPDATE OR DELETE ON public.technical_sheet_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.trilha_so_acrescenta();
COMMIT;
