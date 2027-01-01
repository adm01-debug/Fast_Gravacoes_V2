-- Volta da 20261217022500: remove os 7 indices de FK e restaura o que a migration mexia nas permissoes do espelho.
\set ON_ERROR_STOP on
BEGIN;
-- service_role: a edge erp-api grava no espelho. Os GRANT via tabela ficam como a base os exige;
-- os grants de coluna (por tabela inteira) que a base tem ficam intactos por cima.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cadastros_espelho TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cadastros_espelho_fontes TO service_role;
DROP INDEX IF EXISTS public."idx_autonomous_checklist_templates_created_by";
DROP INDEX IF EXISTS public."idx_autonomous_maintenance_checks_template_id";
DROP INDEX IF EXISTS public."idx_inventory_items_deactivated_by";
DROP INDEX IF EXISTS public."idx_maintenance_sensor_readings_recorded_by";
DROP INDEX IF EXISTS public."idx_production_lots_deleted_by";
DROP INDEX IF EXISTS public."idx_production_lots_updated_by";
DROP INDEX IF EXISTS public."idx_shipments_archived_by";
COMMIT;
