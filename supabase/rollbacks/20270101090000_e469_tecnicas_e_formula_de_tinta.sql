-- Volta da 20270101090000 (E469). Fica fora de supabase/migrations.
-- Nao apaga tecnica ja em uso (jobs, fichas, perfis de maquina) nem formula
-- preenchida: nesses casos preserva o registro e avisa (nao existe tabela de
-- situacao em public.techniques para desativar).
DO $rb$
DECLARE
  v_col text;
  v_id text;
  v_uso integer;
BEGIN
  -- formula: so some se nenhuma ficha tiver formula preenchida
  SELECT column_name INTO v_col FROM information_schema.columns
   WHERE table_schema='public' AND table_name='technical_sheets' AND column_name='ink_formula';
  IF v_col IS NOT NULL THEN
    EXECUTE 'LOCK TABLE public.technical_sheets IN SHARE UPDATE EXCLUSIVE MODE';
    IF EXISTS (SELECT 1 FROM public.technical_sheets WHERE ink_formula IS NOT NULL AND btrim(ink_formula) <> '') THEN
      RAISE NOTICE 'ink_formula mantida: existe formula preenchida';
    ELSE
      ALTER TABLE public.technical_sheets DROP COLUMN ink_formula;
    END IF;
  END IF;

  -- tecnicas: so remove a que nao tiver uso nenhum
  FOREACH v_id IN ARRAY ARRAY['uv-digital','adesivo-resinado','filme-de-recorte'] LOOP
    IF NOT EXISTS (SELECT 1 FROM public.techniques WHERE id = v_id) THEN
      CONTINUE;
    END IF;
    SELECT (SELECT count(*) FROM public.jobs WHERE technique_id = v_id)
         + (SELECT count(*) FROM public.technical_sheets WHERE technique_id = v_id)
         + (SELECT count(*) FROM public.machine_setting_profiles WHERE technique_id = v_id)
      INTO v_uso;
    EXECUTE (
      SELECT 'SELECT $1 + ' || string_agg('(SELECT count(*) FROM ' || c.conrelid::regclass || ' WHERE technique_id = $2)', ' + ')
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'technique_id'
      WHERE c.contype = 'f' AND c.confrelid = 'public.techniques'::regclass
        AND c.conrelid NOT IN ('public.jobs'::regclass,'public.technical_sheets'::regclass,'public.machine_setting_profiles'::regclass)
        AND EXISTS (SELECT 1 FROM pg_class WHERE oid = c.conrelid AND relkind IN ('r','p'))
    ) INTO v_uso USING v_uso, v_id;
    IF v_uso IS NULL THEN v_uso := 0; END IF;
    IF v_uso > 0 THEN
      RAISE NOTICE 'tecnica % mantida: usada em % registro(s)', v_id, v_uso;
    ELSE
      DELETE FROM public.techniques WHERE id = v_id;
    END IF;
  END LOOP;
END $rb$;
