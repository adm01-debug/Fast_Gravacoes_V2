-- Etapas 087 e 155-165 do plano de QA (docs/qa/04-PLANO.md): trocar as policies
-- `FOR ALL ... has_any_active_role()` de 11 tabelas por policies por comando.
--
-- Problema: uma policy `FOR ALL` com `has_any_active_role()` dá a QUALQUER papel
-- ativo (inclusive `operator`) INSERT, UPDATE e DELETE na tabela, mesmo quando
-- nenhuma tela do sistema oferece a operação. Como as policies permissivas se
-- somam com OR, as policies finas que já existiam nessas tabelas (por exemplo
-- "Handover participants can insert tasks") nunca tinham efeito: a ampla já
-- liberava tudo.
--
-- Método: para cada tabela foi mapeado, no código, TODO ponto de escrita
-- (`.from(...).insert/update/upsert/delete`, `.rpc(`, Edge Functions, triggers e
-- funções do banco) e qual papel alcança cada um pela rota/menu. Cada mapa foi
-- conferido por um segundo agente, de forma independente. O resultado está no
-- corpo da PR. Dois princípios:
--   1. onde a escrita existe e é de chão de fábrica, a policy continua ampla
--      (apertar pararia a produção);
--   2. onde NÃO existe caminho de escrita no sistema, a policy deixa de existir
--      para `authenticated` — service_role e cascata de FK não passam por RLS,
--      então os fluxos de servidor e a limpeza por `ON DELETE CASCADE` seguem
--      funcionando.
--
-- Forward-only. Todas as policies são `TO authenticated`, como as atuais.

-- ---------------------------------------------------------------------------
-- 1. lot_quality_inspections — único ponto de escrita: INSERT em
--    src/features/inventory/hooks/useTraceability.ts:304, alcançado só pela rota
--    /traceability (coordinator, manager + bypass de admin). Nenhum UPDATE e
--    nenhum DELETE no código; inspeção é evidência de qualidade com trilha de
--    auditoria (trigger audit_lot_quality_inspections), logo imutável pelo
--    cliente. DELETE em cascata vem de production_lots e não usa esta policy.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can manage inspections" ON public.lot_quality_inspections;
DROP POLICY IF EXISTS "Coordinators can manage quality inspections" ON public.lot_quality_inspections;

DROP POLICY IF EXISTS "Elevated can insert quality inspections" ON public.lot_quality_inspections;
CREATE POLICY "Elevated can insert quality inspections"
  ON public.lot_quality_inspections FOR INSERT TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Admins can delete quality inspections" ON public.lot_quality_inspections;
CREATE POLICY "Admins can delete quality inspections"
  ON public.lot_quality_inspections FOR DELETE TO authenticated
  USING (app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- ---------------------------------------------------------------------------
-- 2. machine_downtime — abrir e encerrar parada de máquina
--    (src/features/production/hooks/useMachineDowntime.ts:41 e :61) é fluxo de
--    operador: INSERT e UPDATE ficam amplos. Nenhum DELETE de navegador existe
--    nesta tabela — parada errada se corrige encerrando, não apagando; quem
--    apaga é o external-db-bridge com service_role, que ignora RLS.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can manage machine downtime" ON public.machine_downtime;

DROP POLICY IF EXISTS "Active roles can insert machine downtime" ON public.machine_downtime;
CREATE POLICY "Active roles can insert machine downtime"
  ON public.machine_downtime FOR INSERT TO authenticated
  WITH CHECK (has_any_active_role());

DROP POLICY IF EXISTS "Active roles can update machine downtime" ON public.machine_downtime;
CREATE POLICY "Active roles can update machine downtime"
  ON public.machine_downtime FOR UPDATE TO authenticated
  USING (has_any_active_role())
  WITH CHECK (has_any_active_role());

-- ---------------------------------------------------------------------------
-- 3. maintenance_item_responses — a única escrita é a RPC
--    public.complete_maintenance_record (SECURITY INVOKER, portanto vale a RLS
--    de quem chama), acionada em src/features/maintenance/hooks/useTPMLifecycleMutations.ts:228
--    pelas telas /tpm e /machines (allowedRoles coordinator+manager, + admin).
--    Não existe UPDATE nem DELETE no código.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can manage item responses" ON public.maintenance_item_responses;

DROP POLICY IF EXISTS "Elevated can insert item responses" ON public.maintenance_item_responses;
CREATE POLICY "Elevated can insert item responses"
  ON public.maintenance_item_responses FOR INSERT TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- ---------------------------------------------------------------------------
-- 4. shift_handover_checklist — operador cria a passagem
--    (src/hooks/shift-handover/useShiftHandoverMutations.ts:20) e marca os itens
--    (:74, checkbox em HandoverDetailsModal.tsx:231): INSERT e UPDATE amplos.
--    Nenhum DELETE no código; a limpeza vem da cascata de shift_handovers.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can manage handover checklist" ON public.shift_handover_checklist;
DROP POLICY IF EXISTS "Coordinators can manage shift handover checklist" ON public.shift_handover_checklist;

DROP POLICY IF EXISTS "Active roles can insert handover checklist" ON public.shift_handover_checklist;
CREATE POLICY "Active roles can insert handover checklist"
  ON public.shift_handover_checklist FOR INSERT TO authenticated
  WITH CHECK (has_any_active_role());

DROP POLICY IF EXISTS "Active roles can update handover checklist" ON public.shift_handover_checklist;
CREATE POLICY "Active roles can update handover checklist"
  ON public.shift_handover_checklist FOR UPDATE TO authenticated
  USING (has_any_active_role())
  WITH CHECK (has_any_active_role());

DROP POLICY IF EXISTS "Elevated can delete handover checklist" ON public.shift_handover_checklist;
CREATE POLICY "Elevated can delete handover checklist"
  ON public.shift_handover_checklist FOR DELETE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- ---------------------------------------------------------------------------
-- 5. shift_occurrences — as policies finas de "participante da passagem" NÃO
--    cobrem o fluxo real e por isso saem:
--      * INSERT: OccurrencesPanel.tsx:52-58 pega a PRIMEIRA passagem aberta do
--        sistema (`.eq('status','open').limit(1)`) e usa esse id; quem registra
--        a ocorrência quase nunca é outgoing/incoming dessa passagem.
--      * UPDATE: a lista do botão "Resolver" vem de useShiftOccurrences(undefined)
--        (OccurrencesPanel.tsx:62) — todas as ocorrências, de qualquer passagem.
--    Mantê-las seria deixar o operador tomar erro de RLS no uso normal da tela.
--    DELETE continua só para papel elevado (nenhuma tela apaga ocorrência);
--    a policy existente é recriada só para trocar `auth.uid()` solto por
--    `(SELECT auth.uid())`, que o Postgres avalia uma vez por consulta.
--    Os dois SELECT idênticos viram um.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can manage occurrences" ON public.shift_occurrences;
DROP POLICY IF EXISTS "Handover participants can insert occurrences" ON public.shift_occurrences;
DROP POLICY IF EXISTS "Handover participants can update occurrences" ON public.shift_occurrences;
DROP POLICY IF EXISTS "Authenticated users can view occurrences" ON public.shift_occurrences;

DROP POLICY IF EXISTS "Active roles can insert occurrences" ON public.shift_occurrences;
CREATE POLICY "Active roles can insert occurrences"
  ON public.shift_occurrences FOR INSERT TO authenticated
  WITH CHECK (has_any_active_role());

DROP POLICY IF EXISTS "Active roles can update occurrences" ON public.shift_occurrences;
CREATE POLICY "Active roles can update occurrences"
  ON public.shift_occurrences FOR UPDATE TO authenticated
  USING (has_any_active_role())
  WITH CHECK (has_any_active_role());

DROP POLICY IF EXISTS "Elevated can delete occurrences" ON public.shift_occurrences;
CREATE POLICY "Elevated can delete occurrences"
  ON public.shift_occurrences FOR DELETE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- ---------------------------------------------------------------------------
-- 6. shift_pending_tasks — INSERT PODE ser apertado: o único insert do front
--    (useShiftHandoverMutations.ts:83 via HandoverDetailsModal.tsx:113) só roda
--    com canEdit, isto é, o usuário é o outgoing_operator_id da passagem aberta;
--    a policy fina que já existia cobre exatamente isso e é recriada com
--    `(SELECT auth.uid())` e nome de tabela qualificado.
--    UPDATE não pode: PendingTasksPanel.tsx:67 deixa qualquer papel ativo mudar
--    o status de qualquer pendência, e a lista do painel não filtra por passagem
--    (useShiftHandoverQueries.ts:68-77). Apertar aqui exige mudar o front antes.
--    DELETE segue elevado; os dois SELECT idênticos viram um.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can manage pending tasks" ON public.shift_pending_tasks;
DROP POLICY IF EXISTS "Coordinators can manage shift pending tasks" ON public.shift_pending_tasks;
DROP POLICY IF EXISTS "Handover participants can update tasks" ON public.shift_pending_tasks;
DROP POLICY IF EXISTS "Authenticated users can view pending tasks" ON public.shift_pending_tasks;

DROP POLICY IF EXISTS "Handover participants can insert tasks" ON public.shift_pending_tasks;
CREATE POLICY "Handover participants can insert tasks"
  ON public.shift_pending_tasks FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shift_handovers h
      WHERE h.id = shift_pending_tasks.handover_id
        AND (h.outgoing_operator_id = (SELECT auth.uid())
             OR h.incoming_operator_id = (SELECT auth.uid()))
    )
    OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can update pending tasks" ON public.shift_pending_tasks;
CREATE POLICY "Active roles can update pending tasks"
  ON public.shift_pending_tasks FOR UPDATE TO authenticated
  USING (has_any_active_role())
  WITH CHECK (has_any_active_role());

DROP POLICY IF EXISTS "Elevated can delete tasks" ON public.shift_pending_tasks;
CREATE POLICY "Elevated can delete tasks"
  ON public.shift_pending_tasks FOR DELETE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- ---------------------------------------------------------------------------
-- 7-9. tpm_execution_alerts / tpm_execution_parts / tpm_execution_supplies —
--    as três são escritas por um único caminho: a RPC
--    public.complete_maintenance_record (SECURITY INVOKER), chamada do
--    MaintenanceExecutionModal, que existe apenas em /tpm e /machines
--    (allowedRoles coordinator+manager, + bypass de admin). Operator não tem
--    rota nem menu. Nenhum UPDATE e nenhum DELETE de runtime: a limpeza vem da
--    cascata de maintenance_records.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can manage tpm execution alerts" ON public.tpm_execution_alerts;

DROP POLICY IF EXISTS "Elevated can insert tpm execution alerts" ON public.tpm_execution_alerts;
CREATE POLICY "Elevated can insert tpm execution alerts"
  ON public.tpm_execution_alerts FOR INSERT TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can manage tpm parts" ON public.tpm_execution_parts;

DROP POLICY IF EXISTS "Elevated can insert tpm parts" ON public.tpm_execution_parts;
CREATE POLICY "Elevated can insert tpm parts"
  ON public.tpm_execution_parts FOR INSERT TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can manage execution supplies" ON public.tpm_execution_supplies;
DROP POLICY IF EXISTS "Active roles can insert execution supplies" ON public.tpm_execution_supplies;

DROP POLICY IF EXISTS "Elevated can insert execution supplies" ON public.tpm_execution_supplies;
CREATE POLICY "Elevated can insert execution supplies"
  ON public.tpm_execution_supplies FOR INSERT TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- ---------------------------------------------------------------------------
-- 10. tpm_notification_queue — fila de notificação. O único acesso de navegador
--    é a tela TPMNotificationQueue.tsx (leitura em :24, UPDATE de retentativa em
--    :40), montada em /tpm (coordinator, manager + admin). A coluna `recipient`
--    guarda e-mail de usuário, então a LEITURA também passa a exigir papel
--    elevado. Quem insere e quem marca falha é servidor: o trigger
--    handle_parameter_alert_notification (SECURITY DEFINER) e a Edge Function
--    tpm-notifications com service_role — nenhum dos dois passa por RLS.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can access tpm notification queue" ON public.tpm_notification_queue;

DROP POLICY IF EXISTS "Elevated can view tpm notification queue" ON public.tpm_notification_queue;
CREATE POLICY "Elevated can view tpm notification queue"
  ON public.tpm_notification_queue FOR SELECT TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Elevated can update tpm notification queue" ON public.tpm_notification_queue;
CREATE POLICY "Elevated can update tpm notification queue"
  ON public.tpm_notification_queue FOR UPDATE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  )
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- ---------------------------------------------------------------------------
-- 11. tpm_severity_configs — tabela de CONFIGURAÇÃO. As três escritas (upsert em
--    TPMSeverityConfigs.tsx:58, delete em :74) saem de /tpm, /machines e /oee,
--    todas staff-only por rota e por menu. Leitura fica ampla: o chão de fábrica
--    consome a severidade calculada. Operator deixa de poder criar, editar e
--    apagar regra de severidade.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active roles can manage severity configs" ON public.tpm_severity_configs;

DROP POLICY IF EXISTS "Elevated can insert severity configs" ON public.tpm_severity_configs;
CREATE POLICY "Elevated can insert severity configs"
  ON public.tpm_severity_configs FOR INSERT TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Elevated can update severity configs" ON public.tpm_severity_configs;
CREATE POLICY "Elevated can update severity configs"
  ON public.tpm_severity_configs FOR UPDATE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  )
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Elevated can delete severity configs" ON public.tpm_severity_configs;
CREATE POLICY "Elevated can delete severity configs"
  ON public.tpm_severity_configs FOR DELETE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );
