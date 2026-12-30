-- F109 -- validar a transicao de status da OS no banco.
--
-- Causa: a regra de transicao so existia em TypeScript
-- (src/features/jobs/services/jobStateMachine.ts). Quem chamasse a API REST
-- direto, ou qualquer codigo futuro que esquecesse canTransition, gravava
-- "finished" -> "queue" ou pulava etapa: o historico de producao mente e o
-- gatilho de embalagem (on_job_finished_create_packaging_task) deixa de ter
-- sentido.
--
-- Este gatilho aplica exatamente o mesmo mapa do jobStateMachine.ts. As duas
-- copias precisam andar juntas: mudar a regra aqui exige mudar o TypeScript, e
-- o teste de contrato em ci (scripts/check-status-transitions.mjs) le os dois
-- arquivos e falha se divergirem.
--
-- Nao mexe em INSERT (OS nasce em 'queue') nem em UPDATE que nao muda status.

BEGIN;

CREATE OR REPLACE FUNCTION app_private.validar_transicao_status_os()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_permitidos text[];
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  v_permitidos := CASE OLD.status
    WHEN 'queue'      THEN ARRAY['scheduled', 'ready', 'cancelled']
    WHEN 'scheduled'  THEN ARRAY['ready', 'production', 'queue', 'cancelled']
    WHEN 'ready'      THEN ARRAY['production', 'scheduled', 'queue', 'cancelled']
    WHEN 'production' THEN ARRAY['paused', 'delayed', 'finished', 'rework', 'cancelled']
    WHEN 'paused'     THEN ARRAY['production', 'cancelled']
    WHEN 'delayed'    THEN ARRAY['production', 'cancelled']
    WHEN 'rework'     THEN ARRAY['production', 'finished', 'cancelled']
    WHEN 'finished'   THEN ARRAY[]::text[]
    WHEN 'cancelled'  THEN ARRAY['queue']
    ELSE NULL
  END;

  -- Status que nao esta no mapa (buffer, packaging, valor novo): deixa passar
  -- como antes, para nao travar rotina existente. O CHECK de jobs.status
  -- continua sendo a barreira de valor.
  IF v_permitidos IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT (NEW.status::text = ANY (v_permitidos)) THEN
    RAISE EXCEPTION
      'Transicao de status invalida: "%" -> "%" (permitidas: %).',
      OLD.status, NEW.status,
      COALESCE(NULLIF(array_to_string(v_permitidos, ', '), ''), 'nenhuma (estado terminal)')
      USING ERRCODE = 'check_violation',
            HINT = 'Use a tela de OS ou as RPCs de producao; a transicao e validada no banco.';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_validar_transicao_status_os ON public.jobs;
CREATE TRIGGER trg_validar_transicao_status_os
  BEFORE UPDATE OF status ON public.jobs
  FOR EACH ROW
  EXECUTE FUNCTION app_private.validar_transicao_status_os();

COMMENT ON FUNCTION app_private.validar_transicao_status_os() IS
  'Espelha TRANSITIONS de src/features/jobs/services/jobStateMachine.ts. Mudar um exige mudar o outro.';

COMMIT;
