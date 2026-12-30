-- Etapa 105 (parte 2): impedir saldo negativo em inventory_items.
--
-- `update_inventory_stock` (20260509124023) faz `current_stock = current_stock - NEW.quantity`
-- sem conferir o saldo. A validação existente (`validate_inventory_stock`) só olha
-- `type = 'OUT'`, então um `ADJUST` para um valor negativo — ou um OUT concorrente
-- que passe na checagem antes do commit do anterior — deixa o saldo abaixo de zero.
-- A trava de linha correta é o próprio banco: um CHECK na coluna.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.inventory_items'::regclass
      AND conname = 'inventory_items_current_stock_nao_negativo'
  ) THEN
    -- Dado legado já negativo não pode derrubar a migration: entra NOT VALID
    -- (vale para toda escrita nova) e fica registrado o que precisa de ajuste.
    ALTER TABLE public.inventory_items
      ADD CONSTRAINT inventory_items_current_stock_nao_negativo
      CHECK (current_stock >= 0) NOT VALID;

    IF EXISTS (SELECT 1 FROM public.inventory_items WHERE current_stock < 0) THEN
      RAISE WARNING 'inventory_items com current_stock negativo (constraint NOT VALID): %',
        (SELECT string_agg(id::text || '=' || current_stock::text, ', ')
           FROM public.inventory_items WHERE current_stock < 0);
    ELSE
      ALTER TABLE public.inventory_items
        VALIDATE CONSTRAINT inventory_items_current_stock_nao_negativo;
    END IF;
  END IF;
END $$;
