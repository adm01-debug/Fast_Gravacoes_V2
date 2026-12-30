-- Etapa 087 — BD-08: separa por operação as policies ALL amplas que sobram.
--
-- As etapas 154-165 já trataram uma tabela por migration (energy_alerts,
-- lot_quality_inspections, machine_downtime, maintenance_item_responses,
-- shift_handover_checklist, shift_occurrences, shift_pending_tasks,
-- tpm_execution_*, tpm_notification_queue, tpm_severity_configs) removendo ou
-- trocando a policy ampla. Esta migration é o rede de segurança do conjunto:
-- para cada tabela listada, se ainda existir uma policy ALL PERMISSIVE cujo
-- predicado seja has_any_active_role(), ela é REMOVIDA e substituída por
-- policies por comando com o MESMO predicado em SELECT/INSERT/UPDATE e
-- DELETE restrito a coordinator/manager/admin.
--
--
-- Prova (PG 16 descartavel, 04/12/2026, s124/s129):
--   ANTES  policy ALL ampla: operador ativo ve 3 linhas e APAGA (ids 2,3 restam);
--   DEPOIS SELECT/INSERT/UPDATE do operador funcionam, DELETE do operador
--          devolve 0 linhas, DELETE de admin apaga 1 linha, reexecucao sem erro.
--   Configuracao igual a producao (app_private sem USAGE para authenticated):
--   operador DELETE 0 linhas, admin DELETE 1 linha.
--
-- Idempotente: tabela ausente é pulada com NOTICE; a migration pode ser
-- reexecutada sem erro e sem duplicar policy.
--
-- Como verificar (banco descartável):
--   operador : SELECT/INSERT/UPDATE funcionam; DELETE é recusado.
--   admin    : DELETE funciona.

DO $$
DECLARE
  _tabelas text[] := ARRAY[
    'lot_quality_inspections',
    'machine_downtime',
    'maintenance_item_responses',
    'shift_handover_checklist',
    'shift_occurrences',
    'shift_pending_tasks',
    'tpm_notification_queue',
    'tpm_execution_alerts',
    'tpm_execution_parts',
    'tpm_execution_supplies',
    'tpm_severity_configs'
  ];
  _t text;
  _p record;
BEGIN
  FOREACH _t IN ARRAY _tabelas LOOP
    IF to_regclass('public.' || _t) IS NULL THEN
      RAISE NOTICE 'f087: public.% ausente, pulando', _t;
      CONTINUE;
    END IF;

    FOR _p IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = _t
        AND cmd = 'ALL'
        AND permissive = 'PERMISSIVE'
        AND qual ILIKE '%has_any_active_role()%'
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', _p.policyname, _t);
      RAISE NOTICE 'f087: removida policy ALL % em public.%', _p.policyname, _t;
    END LOOP;

    -- Sem a ampla, a leitura/escrita por papel ativo precisa continuar existindo.
    -- Se já há policy cobrindo o comando (vinda das 154-165), não duplica.
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = _t AND cmd = 'SELECT'
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.has_any_active_role())',
        'Active roles can select ' || _t, _t);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = _t AND cmd = 'INSERT'
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_any_active_role())',
        'Active roles can insert ' || _t, _t);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = _t AND cmd = 'UPDATE'
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.has_any_active_role()) WITH CHECK (public.has_any_active_role())',
        'Active roles can update ' || _t, _t);
    END IF;

    -- DELETE nunca mais fica aberto a qualquer papel ativo: só supervisão.
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = _t AND cmd = 'DELETE'
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (app_private.has_role(auth.uid(), ''coordinator''::app_role) OR app_private.has_role(auth.uid(), ''manager''::app_role) OR app_private.has_role(auth.uid(), ''admin''::app_role))',
        'Elevated can delete ' || _t, _t);
    END IF;
  END LOOP;
END $$;