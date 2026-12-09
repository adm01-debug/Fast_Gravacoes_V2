-- G13 (auditoria 2026-12-05) — a tela já recusa quantidade <= 0
-- (`useInventory.ts` createMovementMutation e `InventoryCard.tsx`), mas o banco
-- aceita: um INSERT direto em `inventory_movements` com type = 'OUT' e
-- quantity negativa faz `update_inventory_stock` calcular
-- `current_stock - (-N)` — a saída vira entrada e o saldo sobe. O gatilho
-- `validate_inventory_stock` só compara estoque < quantidade, que é falso para
-- negativos. Esta regra fecha a porta no banco, onde vale para qualquer cliente.
--
-- Domínio por tipo (levantado em `update_inventory_stock`):
--   IN / OUT            -> quantity > 0   (zero ou negativo não é movimento)
--   ADJUST / TRANSFER   -> quantity >= 0  (ADJUST define o saldo absoluto, 0 zera
--                          o item; TRANSFER só troca o local e a RPC
--                          `transfer_inventory_items` grava quantity 0, sem mexer
--                          no saldo — exigir > 0 quebraria toda transferência)
--
-- NOT VALID: vale só para linhas novas. Histórico legado que viole a regra não
-- derruba a migration; ela avisa quantas linhas ficaram de fora. Nada é
-- convertido. Idempotente (IF NOT EXISTS). Forward-only, não remove objeto algum.

DO $$
DECLARE
  v_violam bigint;
BEGIN
  IF to_regclass('public.inventory_movements') IS NULL THEN
    RAISE NOTICE 'g13: inventory_movements ausente — nada a fazer';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.inventory_movements'::regclass
       AND conname = 'inventory_movements_quantity_domain_check'
  ) THEN
    RETURN;
  END IF;

  SELECT count(*) INTO v_violam
    FROM public.inventory_movements m
   WHERE NOT (
     (m.type IN ('ADJUST', 'TRANSFER') AND m.quantity >= 0)
     OR (m.type IN ('IN', 'OUT') AND m.quantity > 0)
   );

  IF v_violam > 0 THEN
    RAISE WARNING 'g13: % movimento(s) legado(s) violam a regra de quantidade; o CHECK entra como NOT VALID (vale só para linhas novas)', v_violam;
  END IF;

  ALTER TABLE public.inventory_movements
    ADD CONSTRAINT inventory_movements_quantity_domain_check
    CHECK (
      (type IN ('ADJUST', 'TRANSFER') AND quantity >= 0)
      OR (type IN ('IN', 'OUT') AND quantity > 0)
    ) NOT VALID;
END
$$;
