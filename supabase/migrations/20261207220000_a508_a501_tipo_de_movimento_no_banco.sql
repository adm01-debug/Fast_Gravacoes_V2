-- A.5.8 / A.5.1 — `inventory_movements` aceita qualquer texto em `type`, e os
-- gatilhos de estoque só conhecem IN, OUT e ADJUST. Um valor como 'ENTRADA',
-- 'entrada' ou vazio entra na tabela sem erro e o saldo de `inventory_items`
-- simplesmente não muda — o histórico diz que houve movimento, o estoque diz
-- que não. É exatamente o tipo de divergência que só aparece no inventário
-- anual, quando já não dá para reconstruir a causa.
--
-- O que esta migration faz:
--   1. normaliza o que já existe (histórico legado com minúsculas/espaços);
--   2. fecha a coluna com um CHECK dos tipos que o produto usa hoje
--      (src/features/inventory/hooks/useInventory.ts:42 e
--       src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx:121);
--   3. faz os dois gatilhos RECUSAREM tipo desconhecido em vez de ignorar;
--   4. exige item_id (A.5.1): movimento sem item não afeta saldo nenhum.
--
-- 'TRANSFER' não ajusta saldo — é mudança de posição, registrada em
-- from_location/to_location e já exibida assim na tela (InventoryHistoryTable.tsx:168).
-- Ela entra na lista válida, e o gatilho agora diz isso explicitamente em vez
-- de cair no vazio.
--
-- ADJUST define o saldo pelo valor absoluto informado. Ao desfazer um ADJUST o
-- saldo antigo é desconhecido (a tabela não guarda before/after), então o
-- rollback passa a recusar ADJUST com uma mensagem que manda refazer o ajuste
-- em vez de deixar o saldo errado em silêncio.

-- 1. Normaliza o histórico legado.
UPDATE public.inventory_movements
SET type = upper(btrim(type))
WHERE type IS DISTINCT FROM upper(btrim(type));

-- Qualquer outro valor fora da lista viraria 'OTHER' e seria apagado da
-- memória do negócio; recusar aqui é o certo — o operador confere a linha.
DO $$
DECLARE
  v_estranhos text;
BEGIN
  SELECT string_agg(DISTINCT type, ', ') INTO v_estranhos
  FROM public.inventory_movements
  WHERE type NOT IN ('IN', 'OUT', 'ADJUST', 'TRANSFER');

  IF v_estranhos IS NOT NULL THEN
    RAISE EXCEPTION
      'inventory_movements tem tipos fora de IN/OUT/ADJUST/TRANSFER: %. Corrija as linhas antes de aplicar esta migration.',
      v_estranhos
      USING ERRCODE = '23514';
  END IF;
END;
$$;

-- 2. Coluna fechada (A.5.1 parte de type).
ALTER TABLE public.inventory_movements
  DROP CONSTRAINT IF EXISTS inventory_movements_type_check;
ALTER TABLE public.inventory_movements
  ADD CONSTRAINT inventory_movements_type_check
  CHECK (type IN ('IN', 'OUT', 'ADJUST', 'TRANSFER'));

COMMENT ON COLUMN public.inventory_movements.type IS
  'A.5.8: IN soma, OUT subtrai, ADJUST fixa o saldo absoluto, TRANSFER só muda de local. Valor fora disso é recusado pelo gatilho.';

-- 3. Gatilho de aplicação: tipo desconhecido é erro, não silêncio.
CREATE OR REPLACE FUNCTION public.update_inventory_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.type = 'IN' THEN
    UPDATE public.inventory_items
    SET current_stock = current_stock + NEW.quantity, updated_at = now()
    WHERE id = NEW.item_id;
  ELSIF NEW.type = 'OUT' THEN
    UPDATE public.inventory_items
    SET current_stock = current_stock - NEW.quantity, updated_at = now()
    WHERE id = NEW.item_id;
  ELSIF NEW.type = 'ADJUST' THEN
    UPDATE public.inventory_items
    SET current_stock = NEW.quantity, updated_at = now()
    WHERE id = NEW.item_id;
  ELSIF NEW.type = 'TRANSFER' THEN
    -- Mudança de posição: o total do item não muda, então o saldo fica como está.
    NULL;
  ELSE
    RAISE EXCEPTION 'Tipo de movimento desconhecido: %. Use IN, OUT, ADJUST ou TRANSFER.', NEW.type
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

-- 4. Gatilho de desfazer: espelha a mesma regra.
CREATE OR REPLACE FUNCTION public.rollback_inventory_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.type = 'IN' THEN
    UPDATE public.inventory_items
    SET current_stock = current_stock - OLD.quantity, updated_at = now()
    WHERE id = OLD.item_id;
  ELSIF OLD.type = 'OUT' THEN
    UPDATE public.inventory_items
    SET current_stock = current_stock + OLD.quantity, updated_at = now()
    WHERE id = OLD.item_id;
  ELSIF OLD.type = 'TRANSFER' THEN
    NULL;
  ELSIF OLD.type = 'ADJUST' THEN
    RAISE EXCEPTION
      'Ajuste não pode ser desfeito: o saldo anterior não foi registrado. Faça um novo ajuste com a quantidade correta.'
      USING ERRCODE = '22023';
  ELSE
    RAISE EXCEPTION 'Tipo de movimento desconhecido: %.', OLD.type
      USING ERRCODE = '22023';
  END IF;
  RETURN OLD;
END;
$$;

-- A.5.1: movimento sem item não mexe em saldo nenhum e não tem por que existir.
ALTER TABLE public.inventory_movements
  DROP CONSTRAINT IF EXISTS inventory_movements_item_id_not_null;
ALTER TABLE public.inventory_movements
  ALTER COLUMN item_id SET NOT NULL;
