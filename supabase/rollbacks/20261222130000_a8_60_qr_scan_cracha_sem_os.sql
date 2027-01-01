-- Volta da 20261222130000: job_id volta a ser obrigatorio em qr_scan_history e o indice do cracha sai.
\set ON_ERROR_STOP on
BEGIN;
ALTER TABLE public.qr_scan_history ALTER COLUMN job_id SET NOT NULL;
DROP INDEX IF EXISTS public."idx_qr_scan_history_badge_checkin";
COMMIT;
