-- Aprovador de manutencao passa a ser quem está logado, nao quem a tela diz.
--
-- Medido: public.approve_maintenance_record (20261028233000) grava
-- `approver_id = p_approver_id` direto no registro, e o parametro chega da
-- sessao do navegador (useTPMApprovalMutations.ts:63, ExecutionDetailsModal.tsx:91).
-- Hoje o front manda o proprio auth.uid(), mas nada no banco impede um
-- chamador de mandar o id de outra pessoa: o registro fica "aprovado por"
-- quem nunca aprovou. A trilha de auditoria de manutencao perde o valor.
--
-- Correcao: o corpo passa a usar auth.uid() e ignora o que vier por parametro.
-- O parametro continua na assinatura (p_approver_id) para nao quebrar chamada
-- existente nem o type do Supabase; passa a ser opcional e sem efeito --
-- fica registrado aqui para que ninguem reative por engano.
--
-- SECURITY INVOKER continua: as policies de RLS do aprovador seguem valendo.

CREATE OR REPLACE FUNCTION public.approve_maintenance_record(
  p_record_id uuid,
  p_approver_id uuid DEFAULT NULL,
  p_next_due timestamptz DEFAULT NULL,
  p_schedule_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_approver uuid := auth.uid();
BEGIN
  IF v_approver IS NULL THEN
    RAISE EXCEPTION 'Aprovacao exige sessao autenticada';
  END IF;

  -- Guarda atomica: so aprova quem ainda espera decisao.
  UPDATE public.maintenance_records
     SET status = 'approved',
         approver_id = v_approver,
         approved_at = now(),
         next_scheduled_date_after_approval = p_next_due
   WHERE id = p_record_id
     AND status = 'completed';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro ja foi processado por outra aprovacao/correcao';
  END IF;

  IF p_schedule_id IS NOT NULL THEN
    UPDATE public.maintenance_schedules
       SET last_completed_at = now(),
           next_due_at = p_next_due
     WHERE id = p_schedule_id;

    UPDATE public.maintenance_alerts
       SET is_resolved = true,
           resolved_at = now()
     WHERE schedule_id = p_schedule_id
       AND is_resolved = false;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_maintenance_record(uuid, uuid, timestamptz, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_maintenance_record(uuid, uuid, timestamptz, uuid) TO authenticated, service_role;