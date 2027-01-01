-- Volta da 20270101090000 (E469). Fica fora de supabase/migrations.
-- Nao perde dado: so remove a formula se nenhuma ficha tiver formula
-- preenchida e so remove a tecnica se nada em public a referenciar (FKs de
-- public.techniques descobertas em pg_constraint, nao por lista fixa). Qualquer
-- uso preserva o registro e avisa; nao existe flag de desativacao em
-- public.techniques.
DO $rb$
DECLARE
  v_id text;
  v_uso bigint;
  v_sql text;
  v_fk record;
BEGIN
  -- 1) formula de tinta: so some se nenhuma ficha tiver formula preenchida.
  -- Se houver formula gravada, o desfazer para e avisa: nao apaga dado.
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'technical_sheets' AND column_name = 'ink_formula') THEN
    LOCK TABLE public.technical_sheets IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM public.technical_sheets WHERE btrim(coalesce(ink_formula, '')) <> '') THEN
      RAISE EXCEPTION 'E469: ha formulas de tinta gravadas em technical_sheets.ink_formula; salve os dados antes de desfazer';
    END IF;
    ALTER TABLE public.technical_sheets DROP COLUMN ink_formula;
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
