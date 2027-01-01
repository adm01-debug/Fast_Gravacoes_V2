-- Volta da 20261217022500: remove os indices de FK e devolve as permissoes de cadastros_espelho e cadastros_espelho_fontes.
\set ON_ERROR_STOP on
BEGIN;
DROP INDEX IF EXISTS public."idx_autonomous_checklist_templates_created_by";
DROP INDEX IF EXISTS public."idx_autonomous_maintenance_checks_template_id";
DROP INDEX IF EXISTS public."idx_inventory_items_deactivated_by";
DROP INDEX IF EXISTS public."idx_maintenance_sensor_readings_recorded_by";
DROP INDEX IF EXISTS public."idx_production_lots_deleted_by";
DROP INDEX IF EXISTS public."idx_production_lots_updated_by";
DROP INDEX IF EXISTS public."idx_shipments_archived_by";
GRANT DELETE ON cadastros_espelho TO authenticated;
GRANT INSERT ON cadastros_espelho TO authenticated;
GRANT TRUNCATE ON cadastros_espelho TO authenticated;
GRANT UPDATE ON cadastros_espelho TO authenticated;
GRANT DELETE ON cadastros_espelho_fontes TO authenticated;
GRANT INSERT ON cadastros_espelho_fontes TO authenticated;
GRANT TRUNCATE ON cadastros_espelho_fontes TO authenticated;
GRANT UPDATE ON cadastros_espelho_fontes TO authenticated;
GRANT SELECT ON cadastros_espelho_fontes TO authenticated;
COMMIT;
