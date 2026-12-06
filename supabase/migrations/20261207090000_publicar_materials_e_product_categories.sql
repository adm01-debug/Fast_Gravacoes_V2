-- Etapa 557 (EST-01): publica materials e product_categories na supabase_realtime.
--
-- A #557 ligou assinatura realtime em useSheetCatalogMutations (materials,
-- product_categories) mas nenhuma migration as publicou. Efeito em producao:
-- tela de catalogo da ficha tecnica nao recebe evento, so atualiza no reload.
-- Idempotente: ADD TABLE so roda se a tabela ainda nao estiver na publicacao.
DO $$
DECLARE
  tabelas text[] := ARRAY['materials', 'product_categories'];
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'publicacao supabase_realtime ausente; nada a fazer';
    RETURN;
  END IF;

  FOREACH t IN ARRAY tabelas LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;