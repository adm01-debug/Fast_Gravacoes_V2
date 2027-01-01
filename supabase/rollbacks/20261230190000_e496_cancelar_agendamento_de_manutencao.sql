-- Volta da 20261230190000 (E496): cancelar servico de manutencao deixa de existir.
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Devolve o estado anterior: maintenance_schedules sem as tres colunas de
-- cancelamento, sem o indice de cancelados e sem as duas funcoes novas.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.cancelar_servico_manutencao(uuid, text);
DROP FUNCTION IF EXISTS public.reativar_servico_manutencao(uuid);
DROP INDEX IF EXISTS public.maintenance_schedules_cancelados_idx;

-- As colunas sao a memoria do cancelamento (quando, quem, por que). Se ja
-- houver servico cancelado gravado, o desfazer se recusa a apagar esse
-- historico.
DO $g$ BEGIN
  IF EXISTS (
    SELECT 1 FROM public.maintenance_schedules
    WHERE cancelled_at IS NOT NULL
       OR cancelled_by IS NOT NULL
       OR cancellation_reason IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'desfazer recusado: maintenance_schedules tem servico cancelado gravado';
  END IF;
END $g$;

ALTER TABLE public.maintenance_schedules DROP COLUMN IF EXISTS cancellation_reason;
ALTER TABLE public.maintenance_schedules DROP COLUMN IF EXISTS cancelled_by;
ALTER TABLE public.maintenance_schedules DROP COLUMN IF EXISTS cancelled_at;

COMMIT;