-- Etapa 281 -- desativar item de estoque.
--
-- O cadastro e a edicao ja existiam; "desativar" nao, porque
-- inventory_items nao tinha como marcar um material como fora de linha.
-- Excluir de verdade nao serve: inventory_movements aponta para o item e o
-- historico de consumo tem de continuar batendo.
--
-- is_active (padrao true) + desativado_em/desativado_por para a trilha.
-- Item desativado some das listas de compra e de alerta, mas continua
-- visivel no historico de movimentacoes.
--
-- Idempotente: ADD COLUMN IF NOT EXISTS. CREATE OR REPLACE de nada, porque
-- nenhuma funcao ou policy depende da coluna.

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS deactivated_at timestamptz,
  ADD COLUMN IF NOT EXISTS deactivated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.inventory_items.is_active IS
  'Falso quando o material saiu de linha: some das listas de reposicao e alerta, mas o historico de movimentacoes continua valendo (etapa 281).';

-- Consultas de reposicao/alerta filtram por is_active; indice parcial evita
-- varrer a tabela inteira conforme o catalogo cresce.
CREATE INDEX IF NOT EXISTS idx_inventory_items_active
  ON public.inventory_items (category, name)
  WHERE is_active;

-- Conferencia: a coluna tem de existir depois desta migration.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'inventory_items'
      AND column_name = 'is_active'
  ) THEN
    RAISE EXCEPTION 'inventory_items.is_active nao foi criada';
  END IF;
END $$;
