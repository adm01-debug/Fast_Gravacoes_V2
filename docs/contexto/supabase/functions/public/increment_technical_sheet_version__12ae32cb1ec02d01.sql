CREATE OR REPLACE FUNCTION public.increment_technical_sheet_version()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF (
    OLD.title IS DISTINCT FROM NEW.title OR
    OLD.machine_settings IS DISTINCT FROM NEW.machine_settings OR
    OLD.settings_ranges IS DISTINCT FROM NEW.settings_ranges OR
    OLD.ink_specifications IS DISTINCT FROM NEW.ink_specifications OR
    OLD.tooling_specifications IS DISTINCT FROM NEW.tooling_specifications OR
    OLD.gap_specifications IS DISTINCT FROM NEW.gap_specifications OR
    OLD.challenges_notes IS DISTINCT FROM NEW.challenges_notes OR
    OLD.failure_scenarios IS DISTINCT FROM NEW.failure_scenarios OR
    OLD.quality_requirements IS DISTINCT FROM NEW.quality_requirements OR
    OLD.gifts_product_id IS DISTINCT FROM NEW.gifts_product_id OR
    OLD.ink_id IS DISTINCT FROM NEW.ink_id OR
    OLD.machine_setting_profile_id IS DISTINCT FROM NEW.machine_setting_profile_id OR
    OLD.screen_size IS DISTINCT FROM NEW.screen_size OR
    OLD.screen_mesh_count IS DISTINCT FROM NEW.screen_mesh_count OR
    OLD.squeegee_type IS DISTINCT FROM NEW.squeegee_type OR
    OLD.squeegee_length_cm IS DISTINCT FROM NEW.squeegee_length_cm OR
    OLD.squeegee_shore IS DISTINCT FROM NEW.squeegee_shore OR
    OLD.squeegee_edge IS DISTINCT FROM NEW.squeegee_edge OR
    OLD.coats IS DISTINCT FROM NEW.coats OR
    OLD.uv_conveyor_speed_level IS DISTINCT FROM NEW.uv_conveyor_speed_level OR
    OLD.uv_conveyor_temperature_c IS DISTINCT FROM NEW.uv_conveyor_temperature_c OR
    OLD.flash_cure_temperature_c IS DISTINCT FROM NEW.flash_cure_temperature_c
  ) THEN
    NEW.version = OLD.version + 1;
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$function$
