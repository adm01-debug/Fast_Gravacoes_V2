CREATE OR REPLACE FUNCTION public.notify_tpm_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_maquina text;
  v_tecnico text;
  v_html text;
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    BEGIN
      SELECT name INTO v_maquina FROM public.machines WHERE id = NEW.machine_id;
      v_tecnico := COALESCE(NEW.performed_by_name, 'um técnico');
      v_html := format(
        '<p>A execução de TPM da máquina <strong>%s</strong> concluída por %s aguarda a sua aprovação.</p>',
        replace(replace(replace(COALESCE(v_maquina, 'sem nome'), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'),
        replace(replace(replace(v_tecnico, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
      );

      INSERT INTO public.tpm_notification_queue (machine_id, channel, severity, recipient, payload)
      SELECT DISTINCT
        NEW.machine_id, 'email', 'info', u.email,
        jsonb_build_object(
          'subject', 'TPM aguardando aprovação',
          'html', v_html,
          'maintenance_record_id', NEW.id
        )
      FROM public.user_roles r
      JOIN auth.users u ON u.id = r.user_id
      WHERE r.is_active
        AND r.role IN ('coordinator'::app_role, 'manager'::app_role)
        AND u.email IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM public.tpm_notification_queue q
          WHERE q.recipient = u.email
            AND q.status = 'pending'
            AND q.payload ->> 'maintenance_record_id' = NEW.id::text
        );
    EXCEPTION WHEN others THEN
      RAISE WARNING 'notify_tpm_email falhou para %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$function$
