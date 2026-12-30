-- G11 (parte 2): aprovar manutencao deixa de ser permitido a qualquer logado.
--
-- Medido apos a 20261205121000: approve_maintenance_record ja usa auth.uid(),
-- exigindo sessao. Faltavam as duas guardas de PAPEL:
--
--  1. Qualquer usuario autenticado podia aprovar. A policy de RLS
--     "Owner or elevated can update maintenance records" permite UPDATE em
--     maintenance_records quando performed_by = auth.uid(), o que deixa o
--     proprio executor levar o registro de 'completed' para 'approved'. A
--     aprovacao existe justamente para ser um segundo par de olhos; se o
--     executor assina sozinho, ela nao fiscaliza nada.
--
--  2. Ninguem checava se quem aprova tem papel elevado. A tela de aprovacao
--     so aparece para coordinator/manager/admin, mas o banco nao exigia isso.
--
-- Correcao: exigir papel elevado ativo E recusar quando o aprovador e o
-- proprio executor. SECURITY INVOKER continua: quem nao e elevado continua
-- barrado pela RLS, a funcao passa a recusar antes com mensagem clara.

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
  v_performed_by uuid;
  v_elevado boolean;
BEGIN
  IF v_approver IS NULL THEN
    RAISE EXCEPTION 'Aprovacao exige sessao autenticada';
  END IF;

  -- (2) papel elevado ativo
  v_elevado := app_private.has_role(v_approver, 'coordinator'::public.app_role)
            OR app_private.has_role(v_approver, 'manager'::public.app_role)
            OR app_private.has_role(v_approver, 'admin'::public.app_role);

  IF NOT v_elevado THEN
    RAISE EXCEPTION 'Aprovacao de manutencao exige papel de coordenador, gerente ou administrador';
  END IF;

  SELECT performed_by INTO v_performed_by
    FROM public.maintenance_records
   WHERE id = p_record_id;

  -- (1) quem executou nao aprova a propria manutencao
  IF v_performed_by IS NOT NULL AND v_performed_by = v_approver THEN
    RAISE EXCEPTION 'Quem executou a manutencao nao pode aprova-la; peca a aprovacao a outra pessoa';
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