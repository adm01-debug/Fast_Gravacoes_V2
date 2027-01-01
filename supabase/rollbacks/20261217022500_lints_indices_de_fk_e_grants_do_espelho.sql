-- Volta da 20261217022500. Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Os grants voltam ao estado medido no banco vivo em 17/12/2026 (docs/contexto/supabase/tables/).
-- Os indices nao voltam: sem eles so volta a varredura de FK, nunca muda resultado.

BEGIN;

drop index if exists public.idx_autonomous_checklist_templates_created_by;
drop index if exists public.idx_autonomous_maintenance_checks_template_id;
drop index if exists public.idx_inventory_items_deactivated_by;
drop index if exists public.idx_maintenance_sensor_readings_recorded_by;
drop index if exists public.idx_production_lots_deleted_by;
drop index if exists public.idx_production_lots_updated_by;
drop index if exists public.idx_shipments_archived_by;

grant insert, update, delete, truncate on public.cadastros_espelho to authenticated;
grant select, insert, update, delete, truncate on public.cadastros_espelho_fontes to authenticated;

COMMIT;
