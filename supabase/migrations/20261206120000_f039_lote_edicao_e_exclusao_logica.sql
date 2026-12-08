-- A.6.5 — lote nao tinha como ser editado (produto, quantidade, datas, notas)
-- nem excluido, e nao guardava quem mexeu. Excluir fisicamente um lote apagaria
-- a rastreabilidade (movimentos, inspecoes, genealogia), que responde por uma
-- entrega; por isso a exclusao e logica (`deleted_at`) e quem/quando fica
-- registrado.
--
-- Edicao e exclusao ja sao permitidas pelas policies existentes
-- ("Coordinators can manage production lots" = FOR ALL para coordinator/manager).

ALTER TABLE public.production_lots
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.production_lots.deleted_at IS
  'A.6.5 — quando nao nulo, o lote esta excluido (logico) e nao aparece nas telas.';
COMMENT ON COLUMN public.production_lots.deleted_by IS
  'A.6.5 — quem excluiu o lote (auditoria).';
COMMENT ON COLUMN public.production_lots.updated_by IS
  'A.6.5 — quem editou o lote pela ultima vez (auditoria).';

-- A listagem padrao filtra por deleted_at IS NULL; o indice parcial evita
-- varrer os lotes excluidos.
CREATE INDEX IF NOT EXISTS idx_production_lots_ativos
  ON public.production_lots (created_at DESC)
  WHERE deleted_at IS NULL;

-- Carimba quem editou, sem depender do cliente informar corretamente.
CREATE OR REPLACE FUNCTION public.trg_production_lots_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_by := auth.uid();
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    NEW.deleted_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_production_lots_audit ON public.production_lots;
CREATE TRIGGER trg_production_lots_audit
  BEFORE UPDATE ON public.production_lots
  FOR EACH ROW EXECUTE FUNCTION public.trg_production_lots_audit();
