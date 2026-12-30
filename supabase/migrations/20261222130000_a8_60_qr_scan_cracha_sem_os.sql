-- A.8.60 — a leitura do crachá do operador precisa ser gravada sem vínculo com OS.
--
-- `qr_scan_history.job_id` é NOT NULL com FK para `jobs` (`20251213123245_...sql:4`).
-- O QRScanner usava o UUID nulo como sentinela de `job_id` para o crachá, e essa
-- linha não existe em `jobs`, então a FK `qr_scan_history_job_id_fkey` derrubava o
-- insert: a leitura do crachá nunca chegava ao banco.
--
-- A leitura de crachá é presença do operador, não leitura de OS. Passa a ser
-- gravada com `job_id = NULL` e `action = 'badge_checkin'`. As leituras de OS
-- continuam com `job_id` obrigatório na aplicação (nada muda para elas).

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'qr_scan_history'
       AND column_name = 'job_id'
       AND is_nullable = 'NO'
  ) THEN
    -- Leituras de crachá gravadas antes desta migration (nenhuma: o insert falhava)
    UPDATE public.qr_scan_history
       SET job_id = NULL
     WHERE action = 'badge_checkin'
       AND job_id NOT IN (SELECT id FROM public.jobs);

    ALTER TABLE public.qr_scan_history ALTER COLUMN job_id DROP NOT NULL;
  END IF;
END
$$;

-- A FK já é ON DELETE CASCADE e aceita NULL; índice parcial para as leituras de crachá.
CREATE INDEX IF NOT EXISTS idx_qr_scan_history_badge_checkin
  ON public.qr_scan_history (operator_id, scanned_at DESC)
  WHERE action = 'badge_checkin';

COMMENT ON COLUMN public.qr_scan_history.job_id IS
  'OS associada à leitura. NULL apenas para action = badge_checkin (leitura de crachá do operador, sem OS).';
