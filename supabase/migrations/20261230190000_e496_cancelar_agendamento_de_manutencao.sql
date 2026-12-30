-- E496: maquinas e manutencao completos. Medido em producao antes de codar:
-- cadastro de maquina pela tela (MachinesPage -> useMachineMutations), agendar
-- (CreateScheduleModal) e checklist (ChecklistManager: cria, edita, reordena e
-- exclui) ja existiam. Faltava CANCELAR: a tela so sabia DESATIVAR
-- (is_active = false), e desativar e "paro de vez, sem motivo", nao
-- "este servico de hoje nao vai acontecer".
--
-- Sem o cancelamento, quem cancela um servico tem de falsificar uma execucao
-- (para o vencimento seguinte andar) ou desligar a agenda inteira. Falsificar
-- execucao estraga o MTBF/MTTR e o historico da maquina.
--
-- Aqui: o servico cancelado fica registrado com quando e por que, o vencimento
-- seguinte e reagendado sem inventar execucao, e o historico nao se apaga.

ALTER TABLE public.maintenance_schedules
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancellation_reason text;

COMMENT ON COLUMN public.maintenance_schedules.cancelled_at IS
  'Quando o servico agendado foi cancelado (E496). Nulo = nao cancelado.';
COMMENT ON COLUMN public.maintenance_schedules.cancelled_by IS
  'Quem cancelou o servico agendado (E496).';
COMMENT ON COLUMN public.maintenance_schedules.cancellation_reason IS
  'Por que o servico agendado foi cancelado (E496). Obrigatorio ao cancelar.';

-- A coluna nova entra na auditoria que a tabela ja tem (audit_trigger_func
-- grava a linha inteira, entao nada a fazer); o COMMENT acima documenta.
CREATE INDEX IF NOT EXISTS maintenance_schedules_cancelados_idx
  ON public.maintenance_schedules (cancelled_at)
  WHERE cancelled_at IS NOT NULL;

-- Cancelar = um ato com autor e motivo. Avisos de manutencao ja filtram por
-- is_active (enqueue_tpm_maintenance_notifications), entao cancelar tambem
-- desativa e o aviso para de sair.
CREATE OR REPLACE FUNCTION public.cancelar_servico_manutencao(
  p_schedule_id uuid,
  p_motivo text
)
RETURNS TABLE(schedule_id uuid, proximo_vencimento timestamptz, reativado boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_autor uuid := auth.uid();
  v_agenda public.maintenance_schedules%ROWTYPE;
  v_intervalo integer;
  v_base timestamptz;
  v_proximo timestamptz;
BEGIN
  IF v_autor IS NULL THEN
    RAISE EXCEPTION 'Precisa estar logado para cancelar um servico de manutencao.';
  END IF;

  IF NOT (
    public.has_role(v_autor, 'admin'::public.app_role)
    OR public.has_role(v_autor, 'coordinator'::public.app_role)
    OR public.has_role(v_autor, 'manager'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Quem cancela servico de manutencao e administrador, coordenador ou gestor.';
  END IF;

  IF p_motivo IS NULL OR btrim(p_motivo) = '' THEN
    RAISE EXCEPTION 'Diga o motivo do cancelamento: ele fica no historico da maquina.';
  END IF;

  SELECT * INTO v_agenda FROM public.maintenance_schedules WHERE id = p_schedule_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agendamento % nao existe.', p_schedule_id;
  END IF;

  -- Servico ja cancelado nao volta a ser cancelado por engano.
  IF v_agenda.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Este servico ja foi cancelado em %.', to_char(v_agenda.cancelled_at, 'DD/MM/YYYY HH24:MI');
  END IF;

  v_intervalo := GREATEST(COALESCE(v_agenda.interval_days, 0), 1);
  v_base := COALESCE(v_agenda.next_due_at, now());
  v_proximo := v_base + make_interval(days => v_intervalo);

  UPDATE public.maintenance_schedules
     SET cancelled_at = now(),
         cancelled_by = v_autor,
         cancellation_reason = btrim(p_motivo),
         is_active = false,
         next_due_at = v_proximo
   WHERE id = p_schedule_id;

  -- O aviso pendente daquele servico deixa de valer.
  UPDATE public.maintenance_alerts AS a
     SET is_resolved = true,
         resolved_at = now()
   WHERE a.schedule_id = p_schedule_id
     AND a.is_resolved = false;

  RETURN QUERY SELECT p_schedule_id, v_proximo, false;
END;
$$;

-- Reabrir: o cancelamento foi engano ou o servico volta. Limpa a marca e
-- devolve o vencimento para o ciclo normal.
CREATE OR REPLACE FUNCTION public.reativar_servico_manutencao(p_schedule_id uuid)
RETURNS TABLE(schedule_id uuid, proximo_vencimento timestamptz, reativado boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_autor uuid := auth.uid();
  v_agenda public.maintenance_schedules%ROWTYPE;
  v_intervalo integer;
  v_proximo timestamptz;
BEGIN
  IF v_autor IS NULL THEN
    RAISE EXCEPTION 'Precisa estar logado para reativar um servico de manutencao.';
  END IF;

  IF NOT (
    public.has_role(v_autor, 'admin'::public.app_role)
    OR public.has_role(v_autor, 'coordinator'::public.app_role)
    OR public.has_role(v_autor, 'manager'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Quem reativa servico de manutencao e administrador, coordenador ou gestor.';
  END IF;

  SELECT * INTO v_agenda FROM public.maintenance_schedules WHERE id = p_schedule_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agendamento % nao existe.', p_schedule_id;
  END IF;

  IF v_agenda.cancelled_at IS NULL THEN
    RAISE EXCEPTION 'Este servico nao esta cancelado.';
  END IF;

  v_intervalo := GREATEST(COALESCE(v_agenda.interval_days, 0), 1);
  -- A tabela exige next_due_at >= created_at; sem o piso pelo created_at a
  -- reativacao de uma agenda antiga estourava a restricao.
  v_proximo := GREATEST(
    COALESCE(v_agenda.last_completed_at, v_agenda.created_at) + make_interval(days => v_intervalo),
    now(),
    v_agenda.created_at
  );

  UPDATE public.maintenance_schedules
     SET cancelled_at = NULL,
         cancelled_by = NULL,
         cancellation_reason = NULL,
         is_active = true,
         next_due_at = v_proximo
   WHERE id = p_schedule_id;

  RETURN QUERY SELECT p_schedule_id, v_proximo, true;
END;
$$;

-- O padrao do Supabase concede EXECUTE a anon, authenticated e service_role
-- em toda funcao nova; revogar de PUBLIC nao tira isso. Conferido no ensaio:
-- sem o REVOKE de anon abaixo, o papel anon cancelava o agendamento.
REVOKE ALL ON FUNCTION public.cancelar_servico_manutencao(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reativar_servico_manutencao(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancelar_servico_manutencao(uuid, text) FROM anon;
REVOKE ALL ON FUNCTION public.reativar_servico_manutencao(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.cancelar_servico_manutencao(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reativar_servico_manutencao(uuid) TO authenticated;
