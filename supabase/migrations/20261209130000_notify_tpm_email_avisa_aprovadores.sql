-- `public.notify_tpm_email()` existia como função de gatilho vazia (`RETURN NEW`)
-- e sem gatilho. Regra de negócio dada a ela:
--
--   Quando um técnico conclui uma execução de TPM e ela passa a aguardar
--   aprovação (maintenance_records.status = 'completed'), cada coordenador e
--   gerente ativo com e-mail cadastrado recebe um aviso na fila
--   `tpm_notification_queue` (canal email, severidade 'info'). Quem envia é a
--   edge `tpm-notifications` (Resend), que já trata retentativa e log.
--
-- Não duplica: se já existe item pendente para o mesmo destinatário e a mesma
-- execução, nada é enfileirado. Falha ao enfileirar vira WARNING e não impede a
-- conclusão da execução.

CREATE OR REPLACE FUNCTION public.notify_tpm_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
$$;

REVOKE ALL ON FUNCTION public.notify_tpm_email() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_tpm_email ON public.maintenance_records;
CREATE TRIGGER trg_notify_tpm_email
  AFTER UPDATE OF status ON public.maintenance_records
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_tpm_email();

COMMENT ON FUNCTION public.notify_tpm_email() IS
  'Gatilho: execução de TPM concluída (aguardando aprovação) enfileira e-mail para coordenadores e gerentes ativos; a edge tpm-notifications envia.';
