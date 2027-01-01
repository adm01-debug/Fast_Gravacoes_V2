-- Volta da 20270101090000 (E469). Fica fora de supabase/migrations.
-- Nao perde dado: so remove a formula se nenhuma ficha tiver formula
-- preenchida e so remove a tecnica se nada em public a referenciar (FKs de
-- public.techniques descobertas em pg_constraint, nao por lista fixa). Qualquer
-- uso preserva o registro e avisa; nao existe flag de desativacao em
-- public.techniques.
DO $rb$
DECLARE
  v_col text;
  v_id text;
  v_uso bigint;
  v_sql text;
  v_fk record;
BEGIN
  -- 1) formula de tinta: so some se nenhuma ficha tiver formula preenchida
  SELECT column_name INTO v_col FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'technical_sheets' AND column_name = 'ink_formula';
  IF v_col IS NOT NULL THEN
    EXECUTE 'LOCK TABLE public.technical_sheets IN SHARE UPDATE EXCLUSIVE MODE';
    IF EXISTS (SELECT 1 FROM public.technical_sheets WHERE ink_formula IS NOT NULL AND btrim(ink_formula) <> '') THEN
      RAISE NOTICE 'ink_formula mantida: existe formula preenchida em ficha';
    ELSE
      ALTER TABLE public.technical_sheets DROP COLUMN ink_formula;
      RAISE NOTICE 'ink_formula removida: nenhuma ficha com formula';
    END IF;
  END IF;

  -- 2) tecnicas: so remove a que nao tiver uso nenhum em nenhuma tabela de public
  FOREACH v_id IN ARRAY ARRAY['uv-digital', 'adesivo-resinado', 'filme-de-recorte'] LOOP
    IF NOT EXISTS (SELECT 1 FROM public.techniques WHERE id = v_id) THEN
      CONTINUE;
    END IF;
    v_uso := 0;
    FOR v_fk IN
      SELECT n.nspname AS esquema, c.relname AS tabela, a.attname AS coluna
        FROM pg_constraint k
        JOIN pg_class c ON c.oid = k.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
       WHERE k.contype = 'f'
         AND k.confrelid = 'public.techniques'::regclass
         AND array_length(k.conkey, 1) = 1
         AND n.nspname = 'public'
         AND c.relkind IN ('r', 'p')
    LOOP
      v_sql := format('SELECT $1 + count(*) FROM %I.%I WHERE %I = $2', v_fk.esquema, v_fk.tabela, v_fk.coluna);
      IF v_uso IS NULL THEN
        EXECUTE v_sql INTO v_uso USING 0::bigint, v_id;
      ELSE
        EXECUTE v_sql INTO v_uso USING v_uso, v_id;
      END IF;
    END LOOP;
    IF coalesce(v_uso, 0) > 0 THEN
      RAISE NOTICE 'tecnica % mantida: usada em % registro(s)', v_id, v_uso;
    ELSE
      DELETE FROM public.techniques WHERE id = v_id;
      RAISE NOTICE 'tecnica % removida: sem uso', v_id;
    END IF;
  END LOOP;
END $rb$;
