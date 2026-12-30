-- Etapa 105 — BD-16: `inventory_movements.type` era texto livre e o gatilho
-- `update_inventory_stock` só reage a IN/OUT/ADJUST, ignorando em silêncio
-- qualquer outro valor. Resultado: existia movimento gravado sem mexer no
-- saldo — a pior combinação para controle de estoque. `item_id` também era
-- nullable, então cabia movimento sem item.
--
-- Valores usados pelo sistema (levantados no código e no seed):
--   `src/features/inventory/hooks/useInventory.ts:38` -> IN, OUT, ADJUST, TRANSFER
--   `supabase/seed.sql:219-227`                      -> IN, OUT, ADJUST
-- O CHECK aceita os quatro, porque TRANSFER é o que o app grava na
-- transferência entre depósitos (`useInventory.ts:219`).
--
-- Guarda de dado legado: se produção tiver algum tipo fora do domínio, a
-- migration NÃO derruba a operação — cria o CHECK como NOT VALID (vale só para
-- linhas novas) e avisa quais valores antigos ficaram de fora. Nada é
-- convertido às cegas. `item_id NOT NULL` só é aplicado se não houver
-- movimento sem item (idem: avisa em vez de falhar).
--
-- Idempotente: `IF NOT EXISTS` nas duas alterações.

DO $$
DECLARE
  v_fora text;
BEGIN
  IF to_regclass('public.inventory_movements') IS NULL THEN
    RAISE NOTICE 'etapa 105: inventory_movements ausente — nada a fazer';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.inventory_movements'::regclass
       AND conname = 'inventory_movements_type_check'
  ) THEN
    SELECT string_agg(DISTINCT quote_literal(m.type), ', ')
      INTO v_fora
      FROM public.inventory_movements m
     WHERE m.type NOT IN ('IN', 'OUT', 'ADJUST', 'TRANSFER');

    ALTER TABLE public.inventory_movements
      ADD CONSTRAINT inventory_movements_type_check
      CHECK (type IN ('IN', 'OUT', 'ADJUST', 'TRANSFER')) NOT VALID;

    IF v_fora IS NOT NULL THEN
      RAISE WARNING 'etapa 105: tipos legados fora do dominio ficaram sem validação: %', v_fora;
    ELSE
      ALTER TABLE public.inventory_movements VALIDATE CONSTRAINT inventory_movements_type_check;
      RAISE NOTICE 'etapa 105: CHECK de tipo validado para todas as linhas';
    END IF;
  ELSE
    RAISE NOTICE 'etapa 105: CHECK de tipo ja existe';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'inventory_movements'
       AND column_name = 'item_id' AND is_nullable = 'YES'
  ) THEN
    IF EXISTS (SELECT 1 FROM public.inventory_movements WHERE item_id IS NULL) THEN
      RAISE WARNING 'etapa 105: existem movimentos sem item — item_id NOT NULL NÃO aplicado';
    ELSE
      ALTER TABLE public.inventory_movements ALTER COLUMN item_id SET NOT NULL;
      RAISE NOTICE 'etapa 105: item_id agora é NOT NULL';
    END IF;
  ELSE
    RAISE NOTICE 'etapa 105: item_id já é NOT NULL (ou coluna ausente)';
  END IF;
END $$;