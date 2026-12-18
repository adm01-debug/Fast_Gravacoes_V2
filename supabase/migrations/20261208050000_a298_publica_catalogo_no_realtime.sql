-- `SheetCatalogManagerDialog` (src/components/knowledge/SheetCatalogManagerDialog.tsx)
-- assina `materials` e `product_categories`, mas a publicação supabase_realtime
-- não as continha: cadastrar categoria/material não refletia em nenhuma aba
-- aberta. O teste src/test/realtimePublication.test.ts acusava as duas tabelas
-- como órfãs. Mesmo padrão idempotente da migration 20261208040000 (FOREACH +
-- pg_publication_tables).
DO $$
DECLARE
  v_tabela text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE WARNING 'publicação supabase_realtime inexistente — nada a publicar';
    RETURN;
  END IF;

  FOREACH v_tabela IN ARRAY ARRAY['materials', 'product_categories'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = v_tabela
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tabela);
      RAISE NOTICE 'tabela % adicionada à publicação supabase_realtime', v_tabela;
    END IF;
  END LOOP;
END $$;
