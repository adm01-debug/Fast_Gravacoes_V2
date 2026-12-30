-- G16 / A.4.49 / A.4.50 — remove as duas funcoes de TPM que nunca fizeram nada.
--
-- Por que DROP e nao "fazer funcionar": `public.process_tpm_notifications_cron()`
-- e `public.check_tpm_schedules_notifications()` nasceram em 08/05/2026 como
-- placeholder vazio (corpo = NULL / so comentario). O trabalho real de
-- enfileirar os avisos de prazo e processar a fila com retentativa foi feito
-- na edge function `tpm-notifications`, que desde a G13
-- (20261207120000_g13_agenda_a_notificacao_tpm.sql) tem cron horario.
-- Manter as duas funcoes: (a) sugere ao proximo agente que existe caminho de
-- banco para notificar, (b) entra no revoke de anon/public de cada auditoria.
--
-- Nao ha chamador em codigo, cron, trigger ou policy (verificado por busca em
-- src/ e supabase/). O indice da fila e a tabela permanecem intocados.

BEGIN;

DROP FUNCTION IF EXISTS public.process_tpm_notifications_cron();
DROP FUNCTION IF EXISTS public.check_tpm_schedules_notifications();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE command ILIKE '%process_tpm_notifications_cron%'
                                     OR command ILIKE '%check_tpm_schedules_notifications%') THEN
    RAISE WARNING 'Existe job de pg_cron referenciando funcao TPM removida — revisar cron.job';
  END IF;
EXCEPTION WHEN undefined_table THEN
  NULL; -- pg_cron nao instalado neste banco: nada a checar
END;
$$;

COMMIT;