-- Volta da 20261231220000. Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Desfaz SO o fechamento de acesso: as tabelas e linhas nunca sairam.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'bitrix24_sync_history',
    'bitrix24_oauth_states',
    'bitrix24_oauth_tokens',
    'bitrix24_field_mappings'
  ]
  LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('GRANT ALL ON TABLE public.%I TO anon, authenticated, PUBLIC', t);
      EXECUTE format('COMMENT ON TABLE public.%I IS NULL', t);
    END IF;
  END LOOP;
END;
$$;
