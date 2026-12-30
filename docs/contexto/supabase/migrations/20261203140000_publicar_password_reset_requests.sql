-- Etapa 298 (EST-01): assinatura de tempo real sem publicação morre em silêncio.
--
-- Medido em produção em 03/12/2026 comparando `table: '<tabela>'` no `src/`
-- com `pg_publication_tables`: 25 tabelas assinadas, e **6 publicadas apenas
-- pelo painel do Supabase** (nunca por migration) — `maintenance_records`,
-- `maintenance_schedules`, `operator_goals`, `technical_conversations`,
-- `technical_sheets`, `tpm_parameter_alerts`. Mais uma **sem publicação
-- nenhuma**: `password_reset_requests`, assinada por
-- `src/hooks/useRealtimeResetRequests.tsx` para o coordenador ver o pedido de
-- redefinição de senha aparecer sem recarregar a tela.
--
-- Publicação feita só pela UI não vive no repositório: um ambiente recriado a
-- partir das migrations nasce com a metade das assinaturas mortas. Foi
-- exatamente o que aconteceu antes (26 de 27 assinaturas sem efeito).
--
-- `relreplident` das sete já é 'd' (identity completa), então o evento chega
-- com a linha inteira. O bloco abaixo segue o padrão de
-- 20261129190000_realtime_seguranca_e_crons_por_url_derivada.sql: confere a
-- publicação e a existência da tabela antes de adicionar, então rodar duas
-- vezes não quebra nada.
--
-- Só adiciona à publicação; não mexe em RLS, não cria tabela, não remove nada.
DO $$
DECLARE
  v_tabela text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE WARNING 'publicação supabase_realtime inexistente — nada a publicar';
    RETURN;
  END IF;

  FOREACH v_tabela IN ARRAY ARRAY[
    'password_reset_requests',
    'maintenance_records',
    'maintenance_schedules',
    'operator_goals',
    'technical_conversations',
    'technical_sheets',
    'tpm_parameter_alerts'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = v_tabela
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tabela);
      RAISE NOTICE 'tabela % adicionada à publicação supabase_realtime', v_tabela;
    END IF;
  END LOOP;
END $$
