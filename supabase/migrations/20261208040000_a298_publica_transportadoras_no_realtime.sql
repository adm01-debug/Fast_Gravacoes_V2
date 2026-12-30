-- `useLogistics` (src/features/inventory/hooks/useLogistics.ts:49) assina a tabela
-- shipping_providers no canal `shipping-providers-changes`, mas a publicação
-- supabase_realtime não a continha (nem `shipments`, assinada em useLogistics.ts): cadastrar/editar transportadora não refletia
-- em nenhuma aba aberta. O teste src/test/realtimePublication.test.ts acusava
-- exatamente esta tabela como órfã. Mesmo padrão idempotente da migration
-- 20261129190000 (FOREACH + pg_publication_tables).
DO $$
DECLARE
  v_tabela text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE WARNING 'publicação supabase_realtime inexistente — nada a publicar';
    RETURN;
  END IF;

  FOREACH v_tabela IN ARRAY ARRAY['shipping_providers','shipments'] LOOP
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