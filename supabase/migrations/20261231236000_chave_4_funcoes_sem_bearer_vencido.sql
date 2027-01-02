-- ============================================================================
-- CHAVE-4 — as 4 funcoes que ainda mandavam o Bearer da chave vencida.
--
-- Em producao (31/12/2026) estas quatro funcoes montavam o cabecalho
--   'Authorization', 'Bearer ' || runtime_config.service_role_key
-- junto com 'x-cron-secret'. A chave guardada em runtime_config e a chave
-- antiga (vencida); o destino ja aceita x-cron-secret:
--   send-tpm-email (requireCronSecret + if !providedKey 401)
--   send-loss-risk-alert (requireCronSecret failClosed)
--   auto-promote-jobs (via cron = x-cron-secret presente -> requireCronSecret)
--   erp-api/cadastros/snapshot (ENDPOINTS_CRON + requireCronSecret)
-- Entao o Bearer vira lixo no cabecalho e ainda le a chave vencida a cada
-- disparo. Esta migration tira o Bearer e mantem so x-cron-secret.
--
-- Nenhuma mudanca de regra: mesma URL, mesmo corpo, mesmo x-cron-secret.
-- Idempotente (CREATE OR REPLACE). Rollback:
--   supabase/rollbacks/20261231236000_chave_4_funcoes_volta_ao_bearer.sql
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1) as tres funcoes de 20261008160000 (mesma troca: so x-cron-secret)
-- 1) trigger_send_tpm_email(): mesmo corpo de 20261001143100, trocando
-- current_setting('app.settings.*') por runtime_config_get.
CREATE OR REPLACE FUNCTION public.trigger_send_tpm_email()
RETURNS TRIGGER AS $$
DECLARE
  v_base_url text := app_private.runtime_config_get('functions_base_url');
BEGIN
  IF coalesce(v_base_url, '') = '' THEN
    RAISE WARNING 'runtime_config.functions_base_url não configurado — webhook TPM ignorado neste ambiente';
    RETURN NEW;
  END IF;
  BEGIN
    PERFORM
      net.http_post(
        url := v_base_url || '/send-tpm-email',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', coalesce(app_private.runtime_config_get('cron_secret'), '')
        ),
        body := jsonb_build_object(
          'event_type', 'INSERT',
          'record', row_to_json(NEW)
        )::jsonb
      );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'trigger_send_tpm_email: falha ao notificar (%)', SQLERRM;
  END;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
   SET search_path TO 'public', 'pg_temp';

-- 2) notify_loss_risk(): mesmo corpo de 20261002120000, mesma troca.
CREATE OR REPLACE FUNCTION public.notify_loss_risk()
RETURNS TRIGGER AS $$
DECLARE
  v_base_url text := app_private.runtime_config_get('functions_base_url');
BEGIN
  IF (NEW.severity = 'critical' OR NEW.alert_type = 'out_of_range') THEN
    IF coalesce(v_base_url, '') = '' THEN
      RAISE WARNING 'runtime_config.functions_base_url não configurado — alerta de risco de perda não notificado';
    ELSE
      BEGIN
        PERFORM
          net.http_post(
            url := v_base_url || '/send-loss-risk-alert',
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'x-cron-secret', coalesce(app_private.runtime_config_get('cron_secret'), '')
            ),
            body := jsonb_build_object(
              'record', row_to_json(NEW),
              'event_type', 'INSERT'
            )
          );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'notify_loss_risk: falha ao notificar (%)', SQLERRM;
      END;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
   SET search_path TO 'public', 'pg_temp';

-- 3) trigger_auto_promotion(): além da troca para runtime_config, corrige
-- dois bugs do original (20260512110942): a URL vinha de
-- request.headers::json->>'host' (host do PostgREST, não das functions) e
-- o request nunca mandava x-cron-secret — a edge classificava como
-- user-call e o Bearer service_role caía no auth.getUser → 401. Agora usa
-- functions_base_url da tabela e envia os dois headers, como o fallback
-- do pg_cron.
CREATE OR REPLACE FUNCTION public.trigger_auto_promotion()
RETURNS TRIGGER AS $$
DECLARE
  v_base_url text := app_private.runtime_config_get('functions_base_url');
BEGIN
  IF coalesce(v_base_url, '') = '' THEN
    RAISE WARNING 'runtime_config.functions_base_url não configurado — auto-promotion imediato ignorado';
    RETURN NEW;
  END IF;
  BEGIN
    PERFORM net.http_post(
      url := v_base_url || '/auto-promote-jobs',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', coalesce(app_private.runtime_config_get('cron_secret'), '')
      ),
      body := '{}'::jsonb
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'trigger_auto_promotion: falha ao notificar (%)', SQLERRM;
  END;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
   SET search_path TO 'public', 'pg_temp';

-- 2) agendar_sync (20261229120000): o job de sync deixa de carregar o Bearer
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
      '''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')'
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

COMMIT;