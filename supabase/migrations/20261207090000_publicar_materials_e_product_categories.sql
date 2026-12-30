-- Etapa 557 (EST-01): publica materials e product_categories na supabase_realtime.
--
-- A #557 ligou assinatura realtime em useSheetCatalogMutations (materials,
-- product_categories) mas nenhuma migration as publicou. Efeito em producao:
-- tela de catalogo da ficha tecnica nao recebe evento, so atualiza no reload.
-- Idempotente: cada ADD TABLE so roda se a tabela ainda nao estiver na publicacao.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'publicacao supabase_realtime ausente; nada a fazer';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'materials'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.materials;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'product_categories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.product_categories;
  END IF;
END $$;