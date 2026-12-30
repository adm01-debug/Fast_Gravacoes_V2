-- ============================================================================
-- EST-01 (etapa 298) — inventario e logistica assinam tempo real sem publicacao
-- ============================================================================
-- As telas de Estoque, Rastreabilidade e Logistica abrem canal em
-- `postgres_changes` para 6 tabelas que nunca entraram na publicacao
-- `supabase_realtime`:
--
--   src/features/inventory/hooks/useInventory.ts:56,59   inventory_items, inventory_movements
--   src/features/inventory/hooks/useTraceability.ts:81   production_lots
--   src/features/inventory/hooks/useTraceability.ts:197  lot_movements
--   src/features/inventory/hooks/useLogistics.ts:45,49   shipments, shipping_providers
--
-- Sintoma: o canal abre, o Supabase aceita a assinatura e NUNCA entrega evento
-- — a tela nao quebra, apenas fica desatualizada ate alguem recarregar. Foi o
-- mesmo modo de falha da etapa 041 (26 de 27 assinaturas mortas).
--
-- A etapa 041 republicou apenas as tabelas que o app assinava naquele momento;
-- inventario e logistica entraram depois. Este complemento nao mexe no que ja
-- esta publicado (idempotente por pg_publication_tables).
-- ============================================================================

DO $$
DECLARE
  t text;
  tabelas text[] := ARRAY[
    'inventory_items',
    'inventory_movements',
    'production_lots',
    'lot_movements',
    'shipments',
    'shipping_providers'
  ];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'EST-01: publicacao supabase_realtime inexistente, nada a fazer';
    RETURN;
  END IF;

  FOREACH t IN ARRAY tabelas LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      RAISE NOTICE 'EST-01: tabela % inexistente, pulando', t;
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      RAISE NOTICE 'EST-01: % ja publicada', t;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    RAISE NOTICE 'EST-01: % publicada', t;
  END LOOP;
END $$;
