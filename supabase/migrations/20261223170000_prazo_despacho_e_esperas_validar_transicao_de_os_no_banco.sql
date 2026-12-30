-- Data-limite de despacho e esperas de arte/material na OS.
--
-- Causa: o painel da diretoria (Promo 360) pede dois numeros da Gravacao que o
-- Fast nao conseguia calcular por falta de campo:
--   * ordens em risco de atraso -- a OS so tinha `scheduled_date` (quando vai
--     gravar), nao a data em que precisa sair para a expedicao;
--   * ordens paradas aguardando arte ou material -- `jobs_status_check` nao
--     tinha estado para isso, entao a OS parada ficava em 'queue' contando
--     tempo de fila como se pudesse comecar.
--
-- O que muda:
--   1. `jobs.dispatch_deadline` (date, opcional). Nao preenche o passado.
--   2. Dois estados novos em `jobs_status_check`: 'waiting_art' e
--      'waiting_material'. Os 11 anteriores continuam validos.
--   3. O mapa de transicoes do gatilho F109 ganha as esperas. A OS so entra em
--      espera antes de comecar (fila, agendada ou no jeito) e sai dela para a
--      fila: e nesse retorno que o relogio da gravacao comeca (regra do dono:
--      arte aprovada e material liberado).
--
-- Quando entrou e quando saiu de cada espera: ja fica em
-- `public.job_status_history` (gatilho tr_audit_job_status grava de/para/quando
-- em toda troca de status). Nao ha coluna nova para isso.
--
-- O nome do arquivo termina em `validar_transicao_de_os_no_banco` de proposito:
-- o teste de paridade (jobStateMachine.sqlParity.test.ts) le a ultima migration
-- com esse nome e compara com o mapa do TypeScript.

BEGIN;
-- Espera no maximo 5 segundos por uma trava em jobs. Passando disso, nada e aplicado.
SET LOCAL lock_timeout = '5s';

-- 1) Data-limite de despacho ------------------------------------------------
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS dispatch_deadline date;

COMMENT ON COLUMN public.jobs.dispatch_deadline IS
  'Data-limite de despacho: dia em que a OS precisa sair da gravacao para a expedicao. Opcional; OS antiga fica sem valor.';

-- `authenticated` tem UPDATE por coluna em jobs (nao na tabela): sem este grant
-- a tela nao conseguiria gravar o campo. Quem pode editar continua sendo
-- decidido pelas policies de UPDATE ja existentes.
GRANT UPDATE (dispatch_deadline) ON public.jobs TO authenticated;

-- 2) Estados de espera ------------------------------------------------------
-- NOT VALID + VALIDATE: a lista nova contem a antiga, nenhuma linha existente
-- deixa de passar, e a validacao nao segura a tabela com bloqueio exclusivo.
ALTER TABLE public.jobs DROP CONSTRAINT IF EXISTS jobs_status_check;

ALTER TABLE public.jobs
  ADD CONSTRAINT jobs_status_check
  CHECK (status = ANY (ARRAY[
    'queue'::text, 'ready'::text, 'scheduled'::text, 'production'::text,
    'finished'::text, 'paused'::text, 'cancelled'::text, 'delayed'::text,
    'rework'::text, 'buffer'::text, 'packaging'::text,
    'waiting_art'::text, 'waiting_material'::text
  ])) NOT VALID;

ALTER TABLE public.jobs VALIDATE CONSTRAINT jobs_status_check;

-- 3) Transicoes -------------------------------------------------------------
-- Mesmo corpo da F109, com as esperas. Continua sem SECURITY DEFINER.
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
    WHEN 'queue'            THEN ARRAY['scheduled', 'ready', 'waiting_art', 'waiting_material', 'cancelled']
    WHEN 'scheduled'        THEN ARRAY['ready', 'production', 'queue', 'waiting_art', 'waiting_material', 'cancelled']
    WHEN 'ready'            THEN ARRAY['production', 'scheduled', 'queue', 'waiting_art', 'waiting_material', 'cancelled']
    WHEN 'waiting_art'      THEN ARRAY['queue', 'waiting_material', 'cancelled']
    WHEN 'waiting_material' THEN ARRAY['queue', 'waiting_art', 'cancelled']
    WHEN 'production'       THEN ARRAY['paused', 'delayed', 'finished', 'rework', 'cancelled']
    WHEN 'paused'           THEN ARRAY['production', 'cancelled']
    WHEN 'delayed'          THEN ARRAY['production', 'cancelled']
    WHEN 'rework'           THEN ARRAY['production', 'finished', 'cancelled']
    WHEN 'finished'         THEN ARRAY[]::text[]
    WHEN 'cancelled'        THEN ARRAY['queue']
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

COMMIT;
