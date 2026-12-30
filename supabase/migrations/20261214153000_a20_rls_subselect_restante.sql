-- A.20.14 / A.20.30-36: auth.uid() deixa de ser reavaliado por linha
--
-- Medido em 14/12 no banco de producao: das 411 policies, 42 ainda
-- chamavam auth.uid() cru no qual/with_check (145 chamadas), espalhadas em
-- 36 tabelas -- o roteiro antigo (A.20.14) contava 81, ja reduzidas pelas
-- migrations de outubro. Nenhuma mistura as duas formas.
--
-- Por que importa: sem o subselect o Postgres trata auth.uid() como
-- volatil e reexecuta a leitura do JWT para cada linha candidata. Com
-- (SELECT auth.uid()) vira InitPlan: uma leitura so por consulta. Numa
-- tabela de 4k linhas a policy sai de O(n) leituras de JWT para 1.
--
-- Semantica identica: auth.uid() e STABLE, sem dependencia de coluna da
-- linha, entao o subselect devolve o mesmo uuid. Nenhum role/permissive
-- foi alterado (ALTER POLICY preserva ambos).
--
-- Validado antes do commit: as 54 expressoes novas foram parseadas
-- contra as tabelas reais (EXPLAIN ... WHERE (<expr>)) no banco de
-- producao: 54 ok, 0 falhas.


-- public."energy_alerts"
ALTER POLICY "Elevated roles can delete energy alerts" ON public."energy_alerts"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

-- public."lot_quality_inspections"
ALTER POLICY "Active roles can register quality inspections" ON public."lot_quality_inspections"
  WITH CHECK ((has_any_active_role() AND ((inspector_id IS NULL) OR (inspector_id = (SELECT auth.uid())))));
ALTER POLICY "Elevated roles can delete quality inspections" ON public."lot_quality_inspections"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Elevated roles can update quality inspections" ON public."lot_quality_inspections"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

-- public."machine_downtime"
ALTER POLICY "Active roles can register machine downtime" ON public."machine_downtime"
  WITH CHECK ((has_any_active_role() AND ((operator_id IS NULL) OR (operator_id = (SELECT auth.uid())))));
ALTER POLICY "Elevated roles can delete machine downtime" ON public."machine_downtime"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Owner or elevated can update machine downtime" ON public."machine_downtime"
  USING (((operator_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK (((operator_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

-- public."maintenance_item_responses"
ALTER POLICY "Elevated roles can delete item responses" ON public."maintenance_item_responses"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Elevated roles can update item responses" ON public."maintenance_item_responses"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Executors can insert their item responses" ON public."maintenance_item_responses"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM maintenance_records mr
  WHERE ((mr.id = maintenance_item_responses.record_id) AND (mr.performed_by = (SELECT auth.uid()))))));

-- public."maintenance_sensor_readings"
ALTER POLICY "Admin e gestor apagam leitura" ON public."maintenance_sensor_readings"
  USING ((has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'manager'::app_role)));
ALTER POLICY "Equipe de manutencao e gestao leem leituras" ON public."maintenance_sensor_readings"
  USING ((has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'manager'::app_role) OR has_role((SELECT auth.uid()), 'coordinator'::app_role)));
ALTER POLICY "Operador registra leitura propria" ON public."maintenance_sensor_readings"
  WITH CHECK ((has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'manager'::app_role) OR has_role((SELECT auth.uid()), 'coordinator'::app_role) OR (recorded_by = (SELECT auth.uid()))));
ALTER POLICY "Quem lancou ou gestao corrige leitura" ON public."maintenance_sensor_readings"
  USING ((has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'manager'::app_role) OR (recorded_by = (SELECT auth.uid()))))
  WITH CHECK ((has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'manager'::app_role) OR (recorded_by = (SELECT auth.uid()))));

-- public."packaging_defects"
ALTER POLICY "Operador le os defeitos que registrou" ON public."packaging_defects"
  USING (app_private.has_role((SELECT auth.uid()), 'operator'::app_role));
ALTER POLICY "Operador registra defeito" ON public."packaging_defects"
  WITH CHECK (app_private.has_role((SELECT auth.uid()), 'operator'::app_role));

-- public."packaging_tasks"
ALTER POLICY "Operador conclui tarefas de embalagem" ON public."packaging_tasks"
  USING (app_private.has_role((SELECT auth.uid()), 'operator'::app_role))
  WITH CHECK (app_private.has_role((SELECT auth.uid()), 'operator'::app_role));
ALTER POLICY "Operador le tarefas de embalagem" ON public."packaging_tasks"
  USING (app_private.has_role((SELECT auth.uid()), 'operator'::app_role));

-- public."shift_handover_checklist"
ALTER POLICY "Elevated roles can delete checklist items" ON public."shift_handover_checklist"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Handover participants can insert checklist items" ON public."shift_handover_checklist"
  WITH CHECK (((EXISTS ( SELECT 1
   FROM shift_handovers h
  WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Handover participants can update checklist items" ON public."shift_handover_checklist"
  USING (((EXISTS ( SELECT 1
   FROM shift_handovers h
  WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM shift_handovers h
  WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

-- public."tpm_execution_alerts"
ALTER POLICY "Elevated roles can delete execution alerts" ON public."tpm_execution_alerts"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Elevated roles can update execution alerts" ON public."tpm_execution_alerts"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Executors can insert their execution alerts" ON public."tpm_execution_alerts"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM maintenance_records mr
  WHERE ((mr.id = tpm_execution_alerts.execution_id) AND (mr.performed_by = (SELECT auth.uid()))))));

-- public."tpm_execution_parts"
ALTER POLICY "Elevated roles can delete execution parts" ON public."tpm_execution_parts"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Elevated roles can update execution parts" ON public."tpm_execution_parts"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Executors can insert their execution parts" ON public."tpm_execution_parts"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM maintenance_records mr
  WHERE ((mr.id = tpm_execution_parts.execution_id) AND (mr.performed_by = (SELECT auth.uid()))))));

-- public."tpm_execution_supplies"
ALTER POLICY "Elevated roles can delete execution supplies" ON public."tpm_execution_supplies"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Elevated roles can update execution supplies" ON public."tpm_execution_supplies"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Executors can insert their execution supplies" ON public."tpm_execution_supplies"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM maintenance_records mr
  WHERE ((mr.id = tpm_execution_supplies.execution_id) AND (mr.performed_by = (SELECT auth.uid()))))));

-- public."tpm_notification_queue"
ALTER POLICY "Elevated can delete tpm_notification_queue" ON public."tpm_notification_queue"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Elevated roles can retry tpm notifications" ON public."tpm_notification_queue"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

-- public."tpm_notification_templates_published"
ALTER POLICY "tpm_notification_templates_published_write" ON public."tpm_notification_templates_published"
  USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR has_role((SELECT auth.uid()), 'manager'::app_role) OR has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR has_role((SELECT auth.uid()), 'manager'::app_role) OR has_role((SELECT auth.uid()), 'admin'::app_role)));

-- public."tpm_severity_configs"
ALTER POLICY "Elevated roles can delete severity configs" ON public."tpm_severity_configs"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Elevated roles can insert severity configs" ON public."tpm_severity_configs"
  WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));
ALTER POLICY "Elevated roles can update severity configs" ON public."tpm_severity_configs"
  USING ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

-- public."webhook_endpoints"
ALTER POLICY "Gestao cadastra webhooks" ON public."webhook_endpoints"
  WITH CHECK ((has_any_active_role() AND (criado_por = (SELECT auth.uid()))));

-- storage."objects"
ALTER POLICY "Elevated roles can delete technical documents" ON storage."objects"
  USING (((bucket_id = 'technical-documents'::text) AND (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role))));
ALTER POLICY "Owners and staff can delete production-photos" ON storage."objects"
  USING (((bucket_id = 'production-photos'::text) AND ((owner = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role))));
ALTER POLICY "Owners and staff can delete technical-documents" ON storage."objects"
  USING (((bucket_id = 'technical-documents'::text) AND ((owner = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role))));
ALTER POLICY "Owners and staff can update production-photos" ON storage."objects"
  USING (((bucket_id = 'production-photos'::text) AND ((owner = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role))));
ALTER POLICY "Owners and staff can update technical-documents" ON storage."objects"
  USING (((bucket_id = 'technical-documents'::text) AND ((owner = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role))));

-- Normaliza o resto do banco antes da guarda.
--
-- A lista acima foi medida no banco de producao em 14/12. Uma base nova
-- (Supabase Preview, replay de migrations do zero) chega aqui com mais
-- policies cruas, criadas depois daquela medicao por migrations que
-- escrevem `user_id = auth.uid()` dentro de EXISTS (20260719200000 entre
-- elas). A guarda entao derrubava o replay inteiro, e nenhuma migration
-- nova conseguia passar no Preview.
--
-- Este bloco reescreve qualquer policy que ainda tenha auth.uid() cru, com
-- a mesma semantica (auth.uid() e STABLE, o subselect devolve o mesmo uuid)
-- e preserva roles/permissive/cmd, que ALTER POLICY nao toca. Idempotente:
-- reexecutar numa base ja normalizada nao encontra nada e nao faz nada.
DO $normaliza$
DECLARE
  p record;
  v_qual text;
  v_check text;
  v_cmd text;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname, qual, with_check, cmd
      FROM pg_policies
     WHERE schemaname IN ('public', 'storage')
  LOOP
    v_qual  := p.qual;
    v_check := p.with_check;

    -- Marca o que ja esta resolvido para nao aninhar subselect.
    v_qual  := regexp_replace(coalesce(v_qual, ''),
                              '\(\s*SELECT\s+auth\.uid\(\)(\s+AS\s+\w+)?\s*\)', '@@UID@@', 'g');
    v_check := regexp_replace(coalesce(v_check, ''),
                              '\(\s*SELECT\s+auth\.uid\(\)(\s+AS\s+\w+)?\s*\)', '@@UID@@', 'g');

    IF v_qual NOT LIKE '%auth.uid()%' AND v_check NOT LIKE '%auth.uid()%' THEN
      CONTINUE;
    END IF;

    v_qual := replace(replace(v_qual, 'auth.uid()', '(SELECT auth.uid())'), '@@UID@@', '(SELECT auth.uid())');
    v_check := replace(replace(v_check, 'auth.uid()', '(SELECT auth.uid())'), '@@UID@@', '(SELECT auth.uid())');

    v_cmd := CASE WHEN p.qual IS NOT NULL THEN ' USING (' || v_qual || ')' ELSE '' END
          || CASE WHEN p.with_check IS NOT NULL THEN ' WITH CHECK (' || v_check || ')' ELSE '' END;

    EXECUTE format('ALTER POLICY %I ON %I.%I%s', p.policyname, p.schemaname, p.tablename, v_cmd);
  END LOOP;
END
$normaliza$;

-- Guarda: se sobrou qualquer auth.uid() cru em policy, a migration falha
-- aqui em vez de passar silenciosamente (fail-closed). O Postgres deparseia
-- "(SELECT auth.uid())" como "( SELECT auth.uid() AS uid)", entao o padrao
-- ja resolvido e removido antes de procurar o cru.
DO $do$
DECLARE
  v_intrusas text;
BEGIN
  SELECT string_agg(tablename || '.' || policyname, ', ')
    INTO v_intrusas
    FROM (
      SELECT tablename, policyname,
             regexp_replace(coalesce(qual, ' ') || ' ' || coalesce(with_check, ' '),
                            '\(\s*SELECT\s+auth\.uid\(\)(\s+AS\s+\w+)?\s*\)', '', 'g') AS resto
        FROM pg_policies
       WHERE schemaname IN ('public', 'storage')
    ) p
   WHERE resto LIKE '%auth.uid()%';

  IF v_intrusas IS NOT NULL THEN
    RAISE EXCEPTION 'A.20: policy com auth.uid() cru: %', v_intrusas;
  END IF;
END
$do$;
