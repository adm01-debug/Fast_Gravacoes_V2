-- Etapa 298 (EST-01): publica password_reset_requests na supabase_realtime.
--
-- Achado ao travar a publicacao de tempo real (scripts/ci/check-realtime-publication.mjs):
-- o app assina password_reset_requests (src/features/auth) mas a tabela nunca entrou
-- na publicacao - nem na criacao (20251231024327) nem na republicacao da etapa 041,
-- cuja lista veio das assinaturas que existiam na epoca. O canal abria e nunca entregava
-- evento: o pedido de reset so aparecia para o admin que recarregasse a tela.
--
-- Idempotente: so adiciona se a publicacao existir e a tabela ainda estiver fora.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'publicacao supabase_realtime ausente; nada a fazer';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
      AND tablename = 'password_reset_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.password_reset_requests;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
      AND tablename = 'password_reset_requests'
  ) THEN
    RAISE EXCEPTION 'password_reset_requests segue fora da publicacao realtime';
  END IF;
END $$;