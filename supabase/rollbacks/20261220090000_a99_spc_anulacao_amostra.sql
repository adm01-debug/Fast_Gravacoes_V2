-- Volta da 20261220090000 (A.9.9 anulacao de amostra SPC).
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- ATENCAO: sem estas colunas a tela "Anular amostra" volta a apagar amostra (o
-- DELETE da RLS some sem erro) ou a nao fazer nada. So voltar se for para desfazer de verdade.
-- Amostras ja anuladas NAO voltam a valer: voided_at sai do schema, nao da historia.

BEGIN;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.spc_measurements WHERE voided_at IS NOT NULL;
  IF v_n > 0 THEN
    RAISE EXCEPTION 'desfazer recusado: % amostra(s) anulada(s) com motivo gravado so nestas colunas. Nada foi alterado.', v_n;
  END IF;
END
$guarda$;

DROP POLICY IF EXISTS "Autores anulam amostras SPC" ON public.spc_measurements;
DROP INDEX IF EXISTS public.idx_spc_measurements_ativas;

ALTER TABLE public.spc_measurements
  DROP COLUMN IF EXISTS voided_at,
  DROP COLUMN IF EXISTS voided_by,
  DROP COLUMN IF EXISTS void_reason;

GRANT SELECT, INSERT ON public.spc_measurements TO authenticated;

COMMIT;
