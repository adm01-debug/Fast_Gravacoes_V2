-- ============================================================================
-- BX-01 — descomissionamento do Bitrix24: a agenda de sync deixa de conhecer
-- 'bitrix24'.
--
-- A edge `bitrix24-sync` foi removida (OAuth, pull/push, mapeamentos e
-- webhook) e o CRM proprio (`/crm`, tabela `crm_negocios`) mais o espelho de
-- cadastros (`erp-api/cadastros/snapshot`) passam a cobrir o que ela fazia.
-- A `sync_agendamentos` ainda aceitava `integracao = 'bitrix24'` e `agendar_sync`
-- ainda montava a URL `/bitrix24-sync?action=pull` — um agendamento gravado
-- antes do descomissionamento chamaria uma function 404 a cada execucao.
--
-- Esta migration:
--
--   1. desagenda os jobs do pg_cron que apontavam para a edge removida
--      (`sync-bitrix24` e qualquer job cujo comando cite 'bitrix24-sync');
--   2. apaga as linhas de `sync_agendamentos` da integracao 'bitrix24';
--   3. troca o CHECK `sync_agendamentos_integracao_check` para
--      `('erp', 'cadastros')`;
--   4. reescreve `agendar_sync` sem o ramo 'bitrix24' (mantem a regra de
--      recusar integracao desconhecida).
--
-- Nenhuma outra integracao e afetada: 'erp' e 'cadastros' continuam apontando
-- para `/erp-api/cadastros/snapshot`, como na 20261217021000.
--
-- Idempotente (IF EXISTS / CREATE OR REPLACE / DROP CONSTRAINT IF EXISTS).
-- Rollback:
--   -- recriar o job manualmente e reaplicar:
--   supabase/migrations/20261217021000_int02_agenda_do_espelho_de_cadastros.sql
--   alter table public.sync_agendamentos drop constraint sync_agendamentos_integracao_check;
--   alter table public.sync_agendamentos
--     add constraint sync_agendamentos_integracao_check
--     check (integracao in ('bitrix24', 'erp', 'cadastros'));
-- ============================================================================

BEGIN;

-- 1. fora do agendador do banco
DO $$
DECLARE
  v_job record;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    FOR v_job IN
      SELECT jobid, jobname FROM cron.job
      WHERE jobname = 'sync-bitrix24' OR command LIKE '%bitrix24-sync%'
    LOOP
      PERFORM cron.unschedule(v_job.jobid);
    END LOOP;
  END IF;
END;
$$;

-- 2. linhas da integracao removida
DELETE FROM public.sync_agendamentos WHERE integracao = 'bitrix24';

-- 3. CHECK da tabela
ALTER TABLE public.sync_agendamentos
  DROP CONSTRAINT IF EXISTS sync_agendamentos_integracao_check;

ALTER TABLE public.sync_agendamentos
  ADD CONSTRAINT sync_agendamentos_integracao_check
  CHECK (integracao IN ('erp', 'cadastros'));

-- 4. funcao de agendamento sem o ramo morto
CREATE OR REPLACE FUNCTION public.agendar_sync(p_integracao text, p_horario text)
RETURNS public.sync_agendamentos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'app_private', 'pg_temp'
AS $function$
DECLARE
  v_cron text;
  v_desc text;
  v_base text;
  v_path text;
  v_job text;
  v_row public.sync_agendamentos;
BEGIN
  IF NOT public.has_any_active_role() THEN
    RAISE EXCEPTION 'Sem permissao para agendar sincronizacao.' USING ERRCODE = '42501';
  END IF;

  CASE p_horario
    WHEN '15min' THEN v_cron := '*/15 * * * *'; v_desc := 'A cada 15 minutos';
    WHEN '1hora' THEN v_cron := '0 * * * *';    v_desc := 'A cada hora';
    WHEN '6horas' THEN v_cron := '0 */6 * * *'; v_desc := 'A cada 6 horas';
    WHEN 'diario' THEN v_cron := '0 6 * * *';   v_desc := 'Todo dia as 6h';
    ELSE
      RAISE EXCEPTION 'Horario invalido: %', p_horario USING ERRCODE = '22023';
  END CASE;

  CASE p_integracao
    -- Espelho de cadastros (G20): unico sync de entrada do lado do ERP.
    -- 'erp' e o nome legado do mesmo agendamento.
    WHEN 'cadastros' THEN v_path := '/erp-api/cadastros/snapshot';
    WHEN 'erp' THEN v_path := '/erp-api/cadastros/snapshot';
    ELSE
      RAISE EXCEPTION 'Integracao invalida: %', p_integracao USING ERRCODE = '22023';
  END CASE;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE EXCEPTION 'O agendador do banco (pg_cron) nao esta disponivel neste projeto.'
      USING ERRCODE = 'P0001';
  END IF;

  v_base := app_private.functions_base_url();
  IF v_base IS NULL OR btrim(v_base) = '' THEN
    RAISE EXCEPTION 'Endereco das funcoes nao configurado; o sync nao conseguiria ser chamado.'
      USING ERRCODE = 'P0001';
  END IF;

  v_job := 'sync-' || p_integracao;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = v_job) THEN
    PERFORM cron.unschedule(v_job);
  END IF;

  PERFORM cron.schedule(
    v_job,
    v_cron,
    format(
      'SELECT net.http_post(url := app_private.functions_base_url() || %L, headers := jsonb_build_object('
      '''Content-Type'', ''application/json'', '
      '''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), '
      '''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')'
      '), body := ''{}''::jsonb)',
      v_path
    )
  );

  INSERT INTO public.sync_agendamentos (integracao, cron_expressao, descricao_horario, ativo)
  VALUES (p_integracao, v_cron, v_desc, true)
  ON CONFLICT (integracao) DO UPDATE
    SET cron_expressao = excluded.cron_expressao,
        descricao_horario = excluded.descricao_horario,
        ativo = true
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$function$;

REVOKE ALL ON FUNCTION public.agendar_sync(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.agendar_sync(text, text) TO authenticated, service_role;

COMMIT;
