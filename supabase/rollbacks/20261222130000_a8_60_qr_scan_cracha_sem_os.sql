-- Volta da 20261222130000 (A.8.60 leitura de cracha sem OS).
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- ATENCAO: voltar a obrigatoriedade de job_id faz toda leitura de cracha falhar de novo
-- no insert. Se ja houver leitura de cracha gravada (job_id NULL), o ALTER abaixo para:
-- apague ou associe essas linhas antes.

BEGIN;

DO $guarda$
DECLARE
  v_orfa bigint;
BEGIN
  SELECT count(*) INTO v_orfa FROM public.qr_scan_history WHERE job_id IS NULL;
  IF v_orfa > 0 THEN
    RAISE EXCEPTION
      'desfazer recusado: % leitura(s) de cracha com job_id nulo. Nada foi alterado.',
      v_orfa
      USING HINT = 'exporte e decida o destino dessas leituras antes de voltar a coluna para NOT NULL';
  END IF;
END
$guarda$;

DROP INDEX IF EXISTS public.idx_qr_scan_history_badge_checkin;

ALTER TABLE public.qr_scan_history ALTER COLUMN job_id SET NOT NULL;

COMMENT ON COLUMN public.qr_scan_history.job_id IS NULL;

COMMIT;
