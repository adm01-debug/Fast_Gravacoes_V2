-- Volta da 20261220090000: tira a policy e os grants de UPDATE das colunas de anulacao.
-- As colunas voided_at/voided_by/void_reason e o indice idx_spc_measurements_ativas
-- guardam a marca da anulacao: so saem quando nenhuma amostra foi anulada.
\set ON_ERROR_STOP on
BEGIN;
DROP POLICY IF EXISTS "Autores anulam amostras SPC" ON public.spc_measurements;
DO $rb$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='spc_measurements' AND column_name='voided_at') THEN
    EXECUTE 'REVOKE UPDATE (voided_at, voided_by, void_reason) ON public.spc_measurements FROM PUBLIC, anon, authenticated';
  END IF;
END
$rb$;

DO $rb$
DECLARE
  v_colunas text[] := ARRAY[]::text[];
  v_col text;
  v_tem boolean := false;
  v_sql text;
BEGIN
  FOREACH v_col IN ARRAY ARRAY['voided_at', 'voided_by', 'void_reason'] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'spc_measurements' AND column_name = v_col
    ) THEN
      v_colunas := v_colunas || v_col;
    END IF;
  END LOOP;

  IF array_length(v_colunas, 1) IS NULL THEN
    RETURN;
  END IF;

  LOCK TABLE public.spc_measurements IN ACCESS EXCLUSIVE MODE;

  v_sql := 'SELECT EXISTS (SELECT 1 FROM public.spc_measurements WHERE '
        || (SELECT string_agg(format('%I IS NOT NULL', c), ' OR ')
              FROM unnest(v_colunas) AS c)
        || ')';
  EXECUTE v_sql INTO STRICT v_tem;

  IF v_tem THEN
    RAISE NOTICE 'spc_measurements tem amostra anulada: colunas de anulacao e indice mantidos.';
  ELSE
    FOREACH v_col IN ARRAY v_colunas LOOP
      EXECUTE format('ALTER TABLE public.spc_measurements DROP COLUMN IF EXISTS %I', v_col);
    END LOOP;
    DROP INDEX IF EXISTS public."idx_spc_measurements_ativas";
  END IF;
END
$rb$;
COMMIT;
