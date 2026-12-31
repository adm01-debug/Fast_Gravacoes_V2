-- DESFAZER de 20261222130000_a8_60_qr_scan_cracha_sem_os.
-- ATENCAO: devolver NOT NULL recusa se ja existir leitura de cracha gravada
-- (job_id nulo). O bloco abaixo conta e RECUSA em vez de apagar:
-- nenhuma leitura e removida por este arquivo.
BEGIN;

DROP INDEX IF EXISTS public.idx_qr_scan_history_badge_checkin;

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

ALTER TABLE public.qr_scan_history ALTER COLUMN job_id SET NOT NULL;

COMMENT ON COLUMN public.qr_scan_history.job_id IS NULL;

COMMIT;