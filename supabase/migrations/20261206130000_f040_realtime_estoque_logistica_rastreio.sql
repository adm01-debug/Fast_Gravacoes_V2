-- A.5.24 (A0530): estoque, logistica e rastreabilidade nao tinham tempo real.
-- `useInventory`, `useLogistics` e `useProductionLots` so mostravam o que o
-- proprio usuario acabou de gravar: quando outra pessoa dava entrada em insumo,
-- despachava um envio ou consumia um lote, a tela continuava com o numero
-- antigo ate alguem recarregar — no chao de fabrica isso vira requisicao de
-- material que ja chegou.
--
-- Publicar a tabela e o unico jeito de o Supabase emitir o evento; os hooks
-- assinam via `useRealtimeChannel` e invalidam a query correspondente.
DO $$
DECLARE
  v_tabela text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE WARNING 'publicacao supabase_realtime inexistente — nada a publicar';
    RETURN;
  END IF;

  FOREACH v_tabela IN ARRAY ARRAY[
    'inventory_items',
    'inventory_movements',
    'shipments',
    'production_lots',
    'lot_movements'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = v_tabela
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tabela);
      RAISE NOTICE 'tabela % adicionada a publicacao supabase_realtime', v_tabela;
    END IF;
  END LOOP;
END $$;
