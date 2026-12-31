-- DESFAZER de 20261220090000_a99_spc_anulacao_amostra.
-- ATENCAO: o DROP COLUMN apaga o motivo e a marca de cada amostra ja anulada
-- (o dado nao volta). Confira antes:
--   select count(*) from public.spc_measurements where voided_at is not null;
-- Se houver linha, exporte voided_at/voided_by/void_reason antes.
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

DROP INDEX IF EXISTS public.idx_spc_measurements_ativas;
DROP POLICY IF EXISTS "Autores anulam amostras SPC" ON public.spc_measurements;

ALTER TABLE public.spc_measurements
  DROP COLUMN IF EXISTS void_reason,
  DROP COLUMN IF EXISTS voided_by,
  DROP COLUMN IF EXISTS voided_at;

-- Volta a permissao exatamente como era: so leitura e insercao.
REVOKE UPDATE ON public.spc_measurements FROM authenticated;
GRANT SELECT, INSERT ON public.spc_measurements TO authenticated;

COMMIT;