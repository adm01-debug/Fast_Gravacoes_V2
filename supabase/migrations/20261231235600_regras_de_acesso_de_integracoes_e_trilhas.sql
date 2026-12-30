-- Regras de acesso de integracoes e trilhas: quem opera a maquina nao mexe nelas.
--
-- CAUSA: a 20261206190000 deu em lote "equipe grava" (FOR ALL) a varias tabelas, e as regras de
-- webhook e de agenda pediam so "algum papel ativo". Como as regras se somam, valia a mais larga:
--   * qualquer operador cadastrava um webhook, que manda dado de OS para o endereco escrito nele,
--     e lia o segredo dos que ja existiam;
--   * qualquer operador criava ou apagava a agenda de sincronizacao, na tabela ou pelas funcoes;
--   * coordenador, gerente e administrador podiam apagar o registro das copias de seguranca. Em
--     audit_log o gatilho ja recusava alterar e apagar, mas a regra deixava escrever linha falsa.
--
-- O QUE MUDA:
--   1. audit_log e backup_logs: o app so le. Quem grava sao os gatilhos e a chave de servico;
--   2. webhook_endpoints: coordenador, gerente e administrador cadastram, ligam e removem. O segredo
--      nao e lido pelo app (a tela nunca o usou);
--   3. webhook_deliveries: so a equipe le, e ninguem escreve pelo app;
--   4. agenda de sincronizacao: muda so pelas duas funcoes, que passam a exigir a equipe.
-- Leitura das trilhas continua como esta. Nenhum dado e alterado. Em 27/12/2026 nao havia webhook,
-- entrega nem agenda gravados.
--
-- VOLTA: supabase/rollbacks/20261231235600_regras_de_acesso_de_integracoes_e_trilhas.sql

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. Trilhas
DROP POLICY IF EXISTS "Staff grava audit_log" ON public.audit_log;
DROP POLICY IF EXISTS "Staff grava backup_logs" ON public.backup_logs;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.audit_log, public.backup_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audit_log, public.backup_logs TO authenticated;

-- 2. Cadastro de webhooks
DROP POLICY IF EXISTS "Staff grava webhook_endpoints" ON public.webhook_endpoints;
DROP POLICY IF EXISTS "Perfis ativos leem webhooks" ON public.webhook_endpoints;
DROP POLICY IF EXISTS "Gestao cadastra webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao cadastra webhooks" ON public.webhook_endpoints
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_staff()) AND criado_por = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Gestao atualiza webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao atualiza webhooks" ON public.webhook_endpoints
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_staff())) WITH CHECK ((SELECT public.is_staff()));
DROP POLICY IF EXISTS "Gestao remove webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao remove webhooks" ON public.webhook_endpoints
  FOR DELETE TO authenticated USING ((SELECT public.is_staff()));
REVOKE ALL ON public.webhook_endpoints FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, nome, url, eventos, ativo, criado_por, created_at, updated_at) ON public.webhook_endpoints TO authenticated;
GRANT INSERT (nome, url, eventos, ativo) ON public.webhook_endpoints TO authenticated;
GRANT UPDATE (nome, url, eventos, ativo) ON public.webhook_endpoints TO authenticated;
GRANT DELETE ON public.webhook_endpoints TO authenticated;

-- 3. Entregas
DROP POLICY IF EXISTS "Staff grava webhook_deliveries" ON public.webhook_deliveries;
DROP POLICY IF EXISTS "Perfis ativos leem entregas" ON public.webhook_deliveries;
REVOKE ALL ON public.webhook_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.webhook_deliveries TO authenticated;

-- 4. Agenda de sincronizacao
DROP POLICY IF EXISTS "Staff grava sync_agendamentos" ON public.sync_agendamentos;
DROP POLICY IF EXISTS "Gestao apaga agenda de sync" ON public.sync_agendamentos;
REVOKE ALL ON public.sync_agendamentos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.sync_agendamentos TO authenticated;

-- As duas funcoes, iguais as de producao, trocando "algum papel ativo" por "equipe".
CREATE OR REPLACE FUNCTION public.agendar_sync(p_integracao text, p_horario text)
 RETURNS sync_agendamentos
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
  IF NOT public.is_staff() THEN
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

CREATE OR REPLACE FUNCTION public.remover_agendamento_sync(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_integracao text;
begin
  if not public.is_staff() then
    raise exception 'Sem permissao para remover agendamento.' using errcode = '42501';
  end if;

  delete from public.sync_agendamentos where id = p_id
  returning integracao into v_integracao;
  if v_integracao is null then
    return false;
  end if;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'sync-' || v_integracao) then
      perform cron.unschedule('sync-' || v_integracao);
    end if;
  end if;
  return true;
end;
$function$;

-- Prova: se sobrar escrita aberta, nada disto entra.
DO $prova$
DECLARE
  v_sobra text;
BEGIN
  SELECT string_agg(t.nome || ':' || p.priv, ', ') INTO v_sobra
    FROM unnest(ARRAY['audit_log', 'backup_logs', 'webhook_deliveries', 'sync_agendamentos']) AS t(nome)
   CROSS JOIN unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p(priv)
   WHERE has_table_privilege('authenticated', 'public.' || t.nome, p.priv);
  IF v_sobra IS NOT NULL THEN
    RAISE EXCEPTION 'escrita ainda aberta para usuario do app: %', v_sobra;
  END IF;
  IF has_column_privilege('authenticated', 'public.webhook_endpoints', 'segredo', 'SELECT') THEN
    RAISE EXCEPTION 'o app ainda le o segredo do webhook';
  END IF;
  SELECT string_agg(tablename || ': ' || policyname, ', ') INTO v_sobra
    FROM pg_policies
   WHERE schemaname = 'public' AND tablename IN ('audit_log', 'backup_logs', 'webhook_endpoints', 'webhook_deliveries', 'sync_agendamentos')
     AND cmd <> 'SELECT' AND COALESCE(qual, '') || COALESCE(with_check, '') LIKE '%has_any_active_role%';
  IF v_sobra IS NOT NULL THEN
    RAISE EXCEPTION 'regra larga continua: %', v_sobra;
  END IF;
END
$prova$;

COMMIT;
