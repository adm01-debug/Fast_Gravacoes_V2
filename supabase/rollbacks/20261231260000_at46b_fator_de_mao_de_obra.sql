-- Volta da 20261231260000: tira abc_settings so quando o fator ainda e o padrao 1,20 e
-- ninguem o alterou. Se a gestao mudou o fator (ou ha linha marcada), a tabela fica com a
-- linha, o INSERT/UPDATE de authenticated sai e o DROP nao acontece.
\set ON_ERROR_STOP on
BEGIN;
DO $rb$
DECLARE
  v_tem boolean := to_regclass('public.abc_settings') IS NOT NULL;
  v_mudou boolean := false;
BEGIN
  IF NOT v_tem THEN
    RETURN;
  END IF;

  LOCK TABLE public.abc_settings IN ACCESS EXCLUSIVE MODE;

  EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.abc_settings WHERE labor_hours_factor <> 1.20 OR updated_by IS NOT NULL)'
    INTO STRICT v_mudou;

  IF v_mudou THEN
    RAISE NOTICE 'abc_settings tem valor diferente do padrao: tabela mantida.';
  ELSE
    EXECUTE 'DROP POLICY IF EXISTS "Authenticated users can view abc settings" ON public.abc_settings';
    EXECUTE 'DROP POLICY IF EXISTS "Coordination can change abc settings" ON public.abc_settings';
    EXECUTE 'DROP TABLE IF EXISTS public.abc_settings';
    EXECUTE 'DROP INDEX IF EXISTS public."abc_settings_pkey"';
  END IF;
END
$rb$;
DO $rb$
BEGIN
  IF to_regclass('public.abc_settings') IS NOT NULL THEN
    REVOKE INSERT, UPDATE ON public.abc_settings FROM authenticated;
  END IF;
END
$rb$;
COMMIT;
