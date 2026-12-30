-- Etapa 034 (RN-02): o operador não pode alterar campos comerciais da OS.
--
-- A policy `Operators can update jobs on assigned machines` autoriza UPDATE da
-- LINHA inteira quando a máquina é do operador. O único recorte possível no
-- Postgres para isso é privilégio por coluna: policy não compara "o que mudou".
--
-- `authenticated` cobre operador, coordenador e gestor ao mesmo tempo, então a
-- lista abaixo é a UNIÃO do que cada um grava hoje no aplicativo. Campos
-- comerciais (order_number, client, product, quantity, technique_id,
-- priority, technique_id, estimated_duration, external_ref, created_at)
-- ficam de fora do lado direito; `status` continua na lista porque o Kanban e o
-- quiosque gravam status direto (useKanbanDragDrop, RecentJobsTable, KioskPage).
-- `shipment_id`/`shipping_status` são o vínculo da OS com a expedição
-- (useLogistics), operacional e não comercial.
--
-- Levantamento (código): jobsService.update/updateStatus (status, actual_*,
-- operator_id, lost_pieces, produced_quantity, notes, production_photos,
-- cancel_reason), ProductionRegistrationModal, AlertScheduleModal
-- (scheduled_date, start_time, end_time, machine_id), KanbanBoard/undo
-- (status, updated_at), useDailyDragDrop/useWeeklyDragDrop (scheduled_date,
-- start_time, end_time, machine_id, sort_order), LoadBalancingPanel
-- (machine_id), useLoadBalancingWithActions, usePriorityEscalation (priority),
-- useProductionLosses (lost_pieces via trigger), useOfflineSync (status,
-- produced_quantity, lost_pieces, actual_*), TraceabilityPage (delay_reason,
-- rework_reason, loss_category).

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'jobs'
  ) THEN
    RAISE NOTICE 'public.jobs ausente: nada a fazer';
    RETURN;
  END IF;

  REVOKE UPDATE ON TABLE public.jobs FROM authenticated;

  -- Lista dinamica: colunas legadas ausentes na cadeia versionada
  -- (delay_reason, rework_reason, loss_category antes de
  -- 20261212120000_cadeia_migrations_colunas_ausentes) ficam de fora em vez de
  -- abortar o arquivo em banco limpo.
  EXECUTE (
    SELECT 'GRANT UPDATE (' || string_agg(column_name, ', ' ORDER BY column_name)
        || ') ON TABLE public.jobs TO authenticated'
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'jobs'
       AND column_name IN (
         'status', 'machine_id', 'scheduled_date', 'start_time', 'end_time',
         'actual_start_time', 'actual_end_time', 'operator_id',
         'produced_quantity', 'lost_pieces', 'production_photos', 'notes',
         'updated_at', 'delay_reason', 'rework_reason', 'loss_category',
         'cancel_reason', 'sort_order', 'priority', 'shipment_id',
         'shipping_status'
       )
  );
END $$;
