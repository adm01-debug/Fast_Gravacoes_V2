CREATE OR REPLACE FUNCTION app_private.validar_transicao_status_os()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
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
END $function$
