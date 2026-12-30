-- Etapa 093 (fecha 227 e 230) -- as policies de bloqueio passam a ser RESTRICTIVE.
--
-- Defeito real: as policies que DEVEM proibir escrita do cliente
--   * "Deny direct client writes to job_status_audit"  (20260712231328, FOR ALL USING false)
--   * "Service role only" em public.login_lockouts     (20251231132402, FOR ALL USING false)
-- foram criadas PERMISSIVE. Policy permissiva e combinada com OR: se QUALQUER
-- outra policy da mesma tabela/permissao passar, o `false` desta e ignorado.
-- Nas duas tabelas nao existe outra hoje, entao o efeito pratico esta coberto --
-- mas a trava nao protege nada no dia em que alguem criar/restaurar uma policy
-- ampla (ex.: "Admins can view all" sem `FOR`), que foi exatamente como a
-- etapa 154 teve de consertar energy_alerts. Como RESTRICTIVE a regra e
-- combinada com AND e nunca pode ser anulada.
--
-- Mesmo padrao de 20260910120000_user_roles_writes_require_aal2.sql.
-- Para service_role/owner nada muda: service_role tem BYPASSRLS; a policy e
-- restrita a anon/authenticated.
--
-- Idempotente: a antiga e removida por nome e recriada.

DO $mig$
DECLARE
  v_alvo record;
  v_comentario text;
BEGIN
  FOR v_alvo IN
    SELECT * FROM (VALUES
      -- tabela,             policy antiga (permissiva),                           comentario
      ('job_status_audit',  'Deny direct client writes to job_status_audit', 'Etapa 093/227: RESTRICTIVE -- nenhuma policy futura anula esta trava.'),
      ('login_lockouts',    'Service role only',                             'Etapa 093/230: RESTRICTIVE -- so service_role (BYPASSRLS) acessa; nenhuma policy futura anula esta trava.')
    ) AS t(tabela, policy, comentario)
  LOOP
    IF to_regclass('public.' || v_alvo.tabela) IS NULL THEN
      RAISE NOTICE 'public.% ausente: etapa 093 nao aplicavel', v_alvo.tabela;
      CONTINUE;
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_alvo.policy, v_alvo.tabela);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
      v_alvo.policy, v_alvo.tabela
    );
    EXECUTE format('COMMENT ON POLICY %I ON public.%I IS %L', v_alvo.policy, v_alvo.tabela, v_alvo.comentario);

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
       WHERE schemaname = 'public' AND tablename = v_alvo.tabela
         AND policyname = v_alvo.policy AND permissive = 'RESTRICTIVE'
    ) THEN
      RAISE EXCEPTION 'etapa 093: policy % em public.% nao ficou RESTRICTIVE', v_alvo.policy, v_alvo.tabela;
    END IF;
  END LOOP;
END;
$mig$;

-- ---------------------------------------------------------------------------
-- PROVA (Postgres 16 descartavel):
--   * pg_policies: as duas policies saem de PERMISSIVE para RESTRICTIVE.
--   * com uma policy permissiva ampla criada de proposito ("true"), o
--     authenticated CONTINUA sem acesso (antes da correcao, passava).
--   * service_role continua gravando (BYPASSRLS).
--   * reaplicacao sem erro.
-- ---------------------------------------------------------------------------