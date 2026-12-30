-- Etapa 041 (EST-01): republica na supabase_realtime as tabelas que o app assina.
--
-- Medido em producao antes desta migration: a publicacao continha packaging_tasks,
-- packaging_defects, push_notifications, security_events e blocked_ips. O app assina
-- 23 tabelas de negocio; 19 delas nunca recebiam evento (Kanban, maquinas, alertas,
-- notificacoes, handover, favoritos...). Log puro (error_logs, query_telemetry) fica
-- de fora de proposito: publicar log multiplica trafego sem ganho de tempo real.
-- Idempotente: cada ADD TABLE so roda se a tabela ainda nao estiver na publicacao.
DO $$
DECLARE
  tabelas text[] := ARRAY[
    'jobs', 'machines', 'profiles', 'push_notifications',
    'maintenance_schedules', 'maintenance_records', 'maintenance_alerts',
    'machine_predictions', 'daily_summaries', 'efficiency_alert_history',
    'tpm_parameter_alerts', 'techniques', 'chat_messages',
    'shift_handovers', 'shift_pending_tasks', 'technical_conversations',
    'technical_sheets', 'user_favorites',
    'operator_machines', 'operator_goals', 'qr_scan_history'
  ];
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'publicacao supabase_realtime ausente; nada a fazer';
    RETURN;
  END IF;

  FOREACH t IN ARRAY tabelas LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- Eventos de DELETE so chegam com chave antiga quando a replica identity e FULL.
-- Nenhuma assinatura do app depende de DELETE com coluna: a etapa 041 nao mexe nesse
-- ajuste para nao inflar o WAL de push_notifications (868 kB, a maior da lista).

DO $$
DECLARE
  faltando text;
BEGIN
  SELECT string_agg(t, ', ') INTO faltando
  FROM unnest(ARRAY[
    'jobs', 'machines', 'profiles', 'push_notifications',
    'maintenance_schedules', 'maintenance_records', 'maintenance_alerts',
    'machine_predictions', 'daily_summaries', 'efficiency_alert_history',
    'tpm_parameter_alerts', 'techniques', 'chat_messages',
    'shift_handovers', 'shift_pending_tasks', 'technical_conversations',
    'technical_sheets', 'user_favorites',
    'operator_machines', 'operator_goals', 'qr_scan_history'
  ]) AS t
  WHERE NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
  );
  IF faltando IS NOT NULL THEN
    RAISE EXCEPTION 'tabelas fora da publicacao realtime: %', faltando;
  END IF;
END $$;