-- Etapa 188 — BD-20: as 6 policies de `storage.objects` que ainda chamam
-- `auth.uid()` sem subconsulta (lista `policy_auth_fn_not_wrapped` de
-- `origin/contexto:docs/contexto/supabase/lints.md`; as outras 75 estão na
-- etapa 150). Todas são do bucket de evidência: dono do arquivo ou
-- coordinator/manager. A troca só envolve a chamada em `(select ...)` — quem
-- acessa o quê continua igual.
--
-- Duas travas, porque `storage.objects` é do Supabase e o SQL de storage roda
-- como `postgres`, papel que o projeto hospedado NÃO permite que migrations
-- assumam:
--   1. dentro do bloco só existe SQL genérico de catálogo (`pg_policies`,
--      `ALTER POLICY`) — nenhum `SET ROLE` e nenhuma chamada a
--      `app_private.has_role`, que não resolve no search_path do storage;
--      por isso a checagem de bucket é feita por texto na própria definição;
--   2. se o papel atual não tiver privilégio de owner sobre a tabela, a
--      migration apenas avisa e não tenta alterar (o deploy não falha).
--
-- Idempotente: ALTER POLICY e a segunda execução não encontra nada para trocar.

DO $$
DECLARE
  v_item record;
  v_q text;
  v_using text;
  v_check text;
  v_qtem boolean;
  v_novo_using text;
  v_novo_check text;
  v_cmd text;
  v_alterado int := 0;
  v_pulado int := 0;
  v_sem_permissao int := 0;
BEGIN
  IF NOT pg_has_role(current_user, (SELECT relowner FROM pg_class WHERE oid = 'storage.objects'::regclass), 'USAGE')
     AND NOT pg_has_role(current_user, (SELECT relowner FROM pg_class WHERE oid = 'storage.objects'::regclass), 'MEMBER')
  THEN
    RAISE WARNING 'etapa 188: papel % não é owner de storage.objects — policies não alteradas (aplicar como owner do schema storage)', current_user;
    RETURN;
  END IF;

  FOR v_item IN
    SELECT * FROM (VALUES
    ('objects', 'Owners and staff can delete execution-evidence', 'execution_evidence', 'UPDATE,DELETE'),
    ('objects', 'Owners and staff can delete tpm-evidences', 'tpm_evidences', 'UPDATE,DELETE'),
    ('objects', 'Owners and staff can delete tpm_signatures', 'tpm_signatures', 'UPDATE,DELETE'),
    ('objects', 'Owners and staff can update execution-evidence', 'execution_evidence', 'UPDATE,DELETE'),
    ('objects', 'Owners and staff can update tpm-evidences', 'tpm_evidences', 'UPDATE,DELETE'),
    ('objects', 'Owners and staff can update tpm_signatures', 'tpm_signatures', 'UPDATE,DELETE')
    ) AS t(tab, pol, bucket, cmds)
  LOOP
    IF to_regclass('storage.' || quote_ident(v_item.tab)) IS NULL
       OR NOT EXISTS (
      SELECT 1 FROM pg_policies
       WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = v_item.pol
    ) THEN
      v_pulado := v_pulado + 1;
      RAISE WARNING 'etapa 188: policy ausente, ignorada: storage.%.%', v_item.tab, v_item.pol;
      CONTINUE;
    END IF;

    SELECT qual, with_check, cmd::text
      INTO v_using, v_check, v_cmd
      FROM pg_policies
     WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = v_item.pol;

    -- só mexe se a definição for a esperada (mesmo bucket) e o comando declarado
    IF position(v_item.bucket IN coalesce(v_using, '')) = 0
       OR position(v_cmd IN v_item.cmds) = 0 THEN
      v_pulado := v_pulado + 1;
      RAISE WARNING 'etapa 188: definição divergente (% / %), mantida intocada: storage.%.%',
        v_cmd, coalesce(v_using, '<null>'), v_item.tab, v_item.pol;
      CONTINUE;
    END IF;

    v_qtem := (v_cmd IN ('UPDATE', 'ALL')) AND v_check IS NOT NULL;
    v_novo_using := regexp_replace(v_using, 'auth\.uid\(\)', '(SELECT auth.uid() AS uid)', 'g');
    v_novo_check := CASE WHEN v_qtem THEN regexp_replace(v_check, 'auth\.uid\(\)', '(SELECT auth.uid() AS uid)', 'g') ELSE v_check END;

    IF v_novo_using = v_using AND coalesce(v_novo_check, '') = coalesce(v_check, '') THEN
      CONTINUE;
    END IF;

    IF (v_novo_using ~ 'auth\.(uid|jwt)\(\)' AND v_novo_using !~ '\(SELECT (auth\.uid|auth\.jwt)\(\) AS (uid|jwt)\)')
       OR (v_qtem AND v_novo_check ~ 'auth\.(uid|jwt)\(\)' AND v_novo_check !~ '\(SELECT (auth\.uid|auth\.jwt)\(\) AS (uid|jwt)\)') THEN
      v_sem_permissao := v_sem_permissao + 1;
      RAISE WARNING 'etapa 188: troca incompleta, policy mantida intocada: storage.%.%', v_item.tab, v_item.pol;
      CONTINUE;
    END IF;

    v_q := ' USING (' || v_novo_using || ')';
    IF v_qtem AND coalesce(v_novo_check, '') <> coalesce(v_check, '') THEN
      v_q := v_q || ' WITH CHECK (' || v_novo_check || ')';
    END IF;

    EXECUTE format('ALTER POLICY %I ON storage.%I%s', v_item.pol, v_item.tab, v_q);
    v_alterado := v_alterado + 1;
  END LOOP;

  RAISE NOTICE 'etapa 188: % policies envolvidas, % ausentes/divergentes, % recusadas',
    v_alterado, v_pulado, v_sem_permissao;
END $$;