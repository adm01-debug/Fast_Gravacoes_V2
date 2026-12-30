CREATE OR REPLACE FUNCTION public.enqueue_tpm_maintenance_notifications(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_upcoming_days integer := 7;
  v_ciclo integer := 1;
  v_destinatarios jsonb := '[]'::jsonb;
  v_valor jsonb;
  v_destinatario text;
  v_destino jsonb;
  v_canal text;
  v_enfileirados integer := 0;
  v_agendamento record;
  v_severidade text;
  v_dias integer;
  v_template_id uuid;
  v_template_body text;
  v_subject text;
  v_chave text;
BEGIN
  -- 1. Parametros (todos editaveis pelo gestor via business_config).
  SELECT value INTO v_valor FROM business_config WHERE key = 'tpm_notification_upcoming_days';
  IF v_valor IS NOT NULL AND jsonb_typeof(v_valor) = 'number' AND (v_valor #>> '{}')::numeric >= 0 THEN
    v_upcoming_days := (v_valor #>> '{}')::integer;
  END IF;

  SELECT value INTO v_valor FROM business_config WHERE key = 'tpm_notification_severity_cycle_days';
  IF v_valor IS NOT NULL AND jsonb_typeof(v_valor) = 'number' AND (v_valor #>> '{}')::numeric >= 1 THEN
    v_ciclo := (v_valor #>> '{}')::integer;
  END IF;

  SELECT value INTO v_destinatarios FROM business_config WHERE key = 'tpm_notification_recipients';
  IF v_destinatarios IS NULL OR jsonb_typeof(v_destinatarios) <> 'array' OR jsonb_array_length(v_destinatarios) = 0 THEN
    RAISE NOTICE 'enqueue_tpm_maintenance_notifications: business_config.tpm_notification_recipients vazio; nada a enfileirar.';
    RETURN 0;
  END IF;

  -- 2. Cada agendamento ativo vira no maximo um aviso, com a severidade do momento.
  FOR v_agendamento IN
    SELECT ms.id,
           ms.machine_id,
           ms.name,
           ms.next_due_at,
           m.name AS machine_name,
           m.code AS machine_code,
           FLOOR(EXTRACT(EPOCH FROM (date_trunc('day', ms.next_due_at) - date_trunc('day', p_now))) / 86400)::integer AS dias_restantes
      FROM maintenance_schedules ms
      JOIN machines m ON m.id = ms.machine_id
     WHERE ms.is_active
       AND (
             -- vencida/atrasada: sempre avisa (dias_restantes negativo)
             ms.next_due_at < date_trunc('day', p_now)
             -- vence hoje
          OR (ms.next_due_at >= date_trunc('day', p_now) AND ms.next_due_at < date_trunc('day', p_now) + interval '1 day')
             -- proxima, dentro da janela configurada
          OR ms.next_due_at <= p_now + make_interval(days => v_upcoming_days)
           )
  LOOP
    -- Execucao ja aberta para este agendamento: nao avisa de novo.
    IF EXISTS (
      SELECT 1 FROM maintenance_records mr
       WHERE mr.schedule_id = v_agendamento.id
         AND mr.status IN ('in_progress', 'completed')
         AND mr.created_at >= date_trunc('day', p_now) - make_interval(days => v_ciclo)
    ) THEN
      CONTINUE;
    END IF;

    v_severidade := CASE
      WHEN v_agendamento.dias_restantes < 0 THEN 'overdue'
      WHEN v_agendamento.dias_restantes = 0 THEN 'due'
      ELSE 'upcoming'
    END;
    v_dias := ABS(v_agendamento.dias_restantes);

    -- Severidade desligada na configuracao: nao enfileira.
    IF EXISTS (
      SELECT 1 FROM tpm_severity_configs c
       WHERE c.severity = v_severidade AND c.is_enabled IS FALSE
    ) THEN
      CONTINUE;
    END IF;

    FOR v_destino IN SELECT jsonb_array_elements(v_destinatarios)
    LOOP
      v_destinatario := CASE jsonb_typeof(v_destino)
                          WHEN 'string' THEN v_destino #>> '{}'
                          ELSE COALESCE(v_destino ->> 'recipient', v_destino ->> 'email', v_destino ->> 'phone')
                        END;
      v_canal := CASE jsonb_typeof(v_destino)
                   WHEN 'string' THEN 'email'
                   ELSE COALESCE(v_destino ->> 'channel', 'email')
                 END;

      CONTINUE WHEN v_destinatario IS NULL OR length(trim(v_destinatario)) = 0;

      v_chave := format('maintenance:%s:%s:%s:%s:%s',
                        v_agendamento.id, v_severidade, v_canal,
                        v_destinatario, to_char(v_agendamento.next_due_at, 'YYYYMMDD'));

      -- Ja enfileirado/avisado nesta rodada: nao duplica.
      CONTINUE WHEN EXISTS (
        SELECT 1 FROM tpm_notification_queue q WHERE q.idempotency_key = v_chave
      );

      -- Throttle por severidade: dentro do ciclo, a mesma maquina nao repete o aviso.
      CONTINUE WHEN EXISTS (
        SELECT 1 FROM tpm_notification_logs l
         WHERE l.machine_id = v_agendamento.machine_id
           AND l.severity = v_severidade
           AND l.recipient = v_destinatario
           AND l.channel = v_canal
           AND l.created_at >= p_now - make_interval(days => v_ciclo)
      );

      SELECT t.id, t.template_body, COALESCE(t.subject, format('Alerta TPM (%s)', v_severidade))
        INTO v_template_id, v_template_body, v_subject
        FROM tpm_notification_templates_published t
       WHERE t.severity = v_severidade AND t.channel = v_canal
       ORDER BY t.published_at DESC NULLS LAST
       LIMIT 1;

      INSERT INTO tpm_notification_queue (
        machine_id, template_id, channel, severity, recipient, payload, status, idempotency_key
      ) VALUES (
        v_agendamento.machine_id,
        v_template_id,
        v_canal,
        v_severidade,
        v_destinatario,
        jsonb_build_object(
          'schedule_id', v_agendamento.id,
          'schedule_name', v_agendamento.name,
          'machine_name', v_agendamento.machine_name,
          'machine_code', v_agendamento.machine_code,
          'days', v_dias,
          'days_remaining', v_agendamento.dias_restantes,
          'due_date', to_char(v_agendamento.next_due_at, 'DD/MM/YYYY'),
          'subject', replace(replace(replace(v_subject,
                      '{{machine_name}}', COALESCE(v_agendamento.machine_name, '')),
                      '{{machine_code}}', COALESCE(v_agendamento.machine_code, '')),
                      '{{days}}', v_dias::text),
          'body', replace(replace(replace(replace(replace(v_template_body,
                      '{{machine_name}}', COALESCE(v_agendamento.machine_name, '')),
                      '{{machine_code}}', COALESCE(v_agendamento.machine_code, '')),
                      '{{days}}', v_dias::text),
                      '{{due_date}}', to_char(v_agendamento.next_due_at, 'DD/MM/YYYY')),
                      '{{message}}', COALESCE(v_agendamento.name, ''))
        ),
        'pending',
        v_chave
      )
      ON CONFLICT DO NOTHING;

      v_enfileirados := v_enfileirados + 1;
    END LOOP;
  END LOOP;

  RETURN v_enfileirados;
END;
$function$
