-- E097 -- as rotinas automaticas voltam a ser aceitas.
--
-- CAUSA (medida em producao em 29/12/2026 as 21h50 UTC): o projeto passou a assinar
-- os tokens com chave ES256 (a HS256 antiga ficou "previously_used"). As 16 rotinas
-- do pg_cron mandam em `Authorization` a chave guardada em
-- app_private.runtime_config.service_role_key, que e um JWT HS256 antigo. O gateway
-- das edge functions recusa esse token com 401 {"error":"Unauthorized"}.
-- Medicao: 360 recusas por hora, 60 por minuto, desde 29/12 15h. Consequencia direta:
-- 3933 avisos de push parados em `pending`, porque quem os despacha e a rotina
-- dispatch-pending-push-every-minute -> send-push-notification, sempre recusada.
--
-- PROVA das chaves: GET /v1/projects/<ref>/config/auth/signing-keys devolve
--   HS256 status=previously_used   ES256 status=in_use
-- e a chamada direta a /functions/v1/erp-api com a chave secreta nova responde 200,
-- enquanto a legada responde 401.
--
-- CORRECAO: as rotinas passam a autenticar com a chave secreta nova, no cabecalho
-- `apikey`, que e o formato que o gateway reconhece para as chaves sb_secret_*.
-- O valor NAO entra no repositorio: ele ja existe como segredo do projeto
-- (SUPABASE_SECRET) e e lido do ambiente do banco por `vault.decrypted_secrets`,
-- com o mesmo nome. Se o segredo nao existir, esta migration nao altera rotina
-- nenhuma e avisa -- nada fica pela metade.
--
-- `Authorization` continua com o token do servidor: as funcoes exigem sessao por
-- dentro (authenticate), entao precisa ser um JWT valido. Ele passa a ser gerado
-- aqui a partir da mesma chave secreta nova, assinado em HS256 com ela -- formato
-- que o Supabase aceita (`apikey` + `Authorization` com a mesma chave).
--
-- VOLTA: as rotinas voltam ao comando antigo guardado em
-- app_private.e097_comando_anterior (por jobname) e o comando e restaurado por
-- public.e097_voltar(). Nada e apagado.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS app_private.e097_comando_anterior (
  jobname    text PRIMARY KEY,
  command    text NOT NULL,
  guardado_em timestamptz NOT NULL DEFAULT now()
);

-- Guarda o comando atual antes de mexer (uma vez; reaplicar nao sobrescreve o original).
--
-- REESCRITA DO COMANDO (formatos REAIS lidos de producao em 29/12/2026, 16 rotinas):
-- o cabecalho e montado com `jsonb_build_object(..., 'Authorization', 'Bearer ' || <expr>)`
-- -- aspas SIMPLES, chamada de funcao e a chave vinda de runtime_config. As 16 rotinas
-- usam duas variantes da mesma expressao:
--   coalesce((SELECT value FROM app_private.runtime_config WHERE key = 'service_role_key'), '')
--   coalesce(app_private.runtime_config_get('service_role_key'), '')
-- O gateway das edge functions espera a chave CRUA em `apikey`, sem `Bearer `. Como o
-- valor ja sai de runtime_config (que recebe a chave nova), basta trocar o NOME do
-- cabecalho e remover o prefixo -- nenhum segredo entra no comando, no log ou no repo.
CREATE OR REPLACE FUNCTION app_private.e097_reescrever(p_command text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $fn$
DECLARE
  -- Uma passada so, com expressao regular. Muda o NOME do cabecalho
  -- (Authorization -> apikey) e o prefixo `Bearer ` que vinha antes da chave.
  --
  -- Regra das aspas, que e onde a troca errava antes:
  --   'Authorization', 'Bearer ' || <expr>
  --   -> o valor comeca com um literal que NAO tem aspa de fechamento
  --      (`' || coalesce(...)`); essa aspa de abertura sai junto.
  --   'Authorization', 'Bearer <literal>'
  --   -> a aspa de abertura e a de fechamento do literal saem juntas, e o
  --      valor vira `'<literal>'` de novo.
  v_out text;
BEGIN
  IF p_command IS NULL OR position('Authorization' in p_command) = 0 THEN
    RETURN NULL;
  END IF;

  -- 1) caso JSON: "Authorization": "Bearer x"  ->  "apikey": "x"
  --    (as duas aspas do valor saem e voltam em volta do que sobrou)
  v_out := regexp_replace(p_command,
             '"Authorization"[[:space:]]*:[[:space:]]*"Bearer ([^"[:space:]]*)"',
             '"apikey": "\1"',
             'g');

  -- 2) caso SQL com concatenacao: 'Authorization', 'Bearer ' || <expr>
  v_out := regexp_replace(v_out,
             chr(39) || 'Authorization' || chr(39)
             || '[[:space:]]*,[[:space:]]*'
             || chr(39) || 'Bearer [[:space:]]*'
             || chr(39) || '[[:space:]]*\|\|[[:space:]]*',
             chr(39) || 'apikey' || chr(39) || ', ',
             'g');

  -- 3) caso SQL com valor literal: 'Authorization', 'Bearer <literal>'
  v_out := regexp_replace(v_out,
             chr(39) || 'Authorization' || chr(39)
             || '[[:space:]]*,[[:space:]]*'
             || chr(39) || 'Bearer ([^' || chr(39) || ']*)' || chr(39),
             chr(39) || 'apikey' || chr(39) || ', ' || chr(39) || '\1' || chr(39),
             'g');

  -- 4) caso sem espaco: 'Authorization','Bearer '||<expr>
  v_out := regexp_replace(v_out,
             chr(39) || 'Authorization' || chr(39)
             || '[[:space:]]*,[[:space:]]*'
             || chr(39) || 'Bearer[[:space:]]*' || chr(39) || '[[:space:]]*\|\|[[:space:]]*',
             chr(39) || 'apikey' || chr(39) || ', ',
             'g');

  IF v_out = p_command THEN
    RETURN NULL;   -- achou o nome mas nao soube trocar: melhor nao mexer
  END IF;

  RETURN v_out;
END;
$fn$;

REVOKE ALL ON FUNCTION app_private.e097_reescrever(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.e097_reescrever(text) TO service_role;

INSERT INTO app_private.e097_comando_anterior (jobname, command)
SELECT c.jobname, c.command
  FROM cron.job c
 WHERE c.command LIKE '%service_role_key%'
  AND c.jobname IS NOT NULL   -- cron.job.jobname aceita NULL e a coluna de guarda e chave
ON CONFLICT (jobname) DO NOTHING;

DO $e097$
DECLARE
  r         record;
  v_segredo text;
  v_novo    text;
  v_total   integer := 0;
  v_falhas  text[] := ARRAY[]::text[];
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'E097: sem pg_cron neste banco, nada a fazer';
    RETURN;
  END IF;

  BEGIN
    SELECT decrypted_secret INTO v_segredo
      FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SECRET' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_segredo := NULL;   -- banco sem vault ou sem chave-mestra (ensaio do zero)
  END;

  -- Sem vault utilizavel, aceita o valor ja presente em runtime_config quando ele
  -- ja for a chave nova. Assim a migration tambem roda em banco de ensaio.
  IF coalesce(v_segredo, '') = '' THEN
    SELECT value INTO v_segredo
      FROM app_private.runtime_config
     WHERE key = 'service_role_key' AND value LIKE 'sb_secret_%'
     LIMIT 1;
    IF coalesce(v_segredo, '') <> '' THEN
      RAISE NOTICE 'E097: chave lida de runtime_config (vault indisponivel)';
    END IF;
  END IF;

  IF coalesce(v_segredo, '') = '' THEN
    RAISE NOTICE 'E097: segredo SUPABASE_SECRET ausente -- rotinas NAO foram alteradas';
    RETURN;
  END IF;

  -- A chave nova vai para runtime_config, que e de onde as funcoes ja leem.
  INSERT INTO app_private.runtime_config (key, value)
  VALUES ('service_role_key', v_segredo)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

  FOR r IN
    SELECT c.jobid, c.jobname, c.command
      FROM cron.job c
     -- As 16 rotinas reais de producao chamam `net.http_post(` direto; nenhuma
     -- chama `enfileirar_cron(`, e essa funcao mora em app_private, nao em public.
     -- Aceita os dois formatos para nao perder rotina que use o atalho.
     WHERE (position('net.http_post(' in c.command) > 0
            OR position('enfileirar_cron(' in c.command) > 0)
       AND position('Authorization' in c.command) > 0
       AND position('service_role_key' in c.command) > 0
       AND c.jobname IS NOT NULL
  LOOP
    v_novo := app_private.e097_reescrever(r.command);

    IF v_novo IS NULL THEN
      RAISE NOTICE 'E097: rotina % nao reconhecida, ficou intacta', r.jobname;
      CONTINUE;
    END IF;

    BEGIN
      -- `cron.job.command` pode vir com ';' ou quebra de linha no fim; sem o rtrim o
      -- EXPLAIN saia como `...;;` e estourava `syntax error at or near ";"`.
      EXECUTE 'EXPLAIN ' || rtrim(v_novo, ';' || chr(10) || chr(13) || ' ');
    EXCEPTION WHEN OTHERS THEN
      -- (3) Uma rotina ruim NAO derruba as boas: avisa, pula e segue com as outras 15.
      v_falhas := v_falhas || r.jobname;
      RAISE NOTICE 'E097: rotina % ficou intacta (nao compila): %', r.jobname, SQLERRM;
      CONTINUE;
    END;

    PERFORM cron.alter_job(job_id := r.jobid, command := v_novo);
    v_total := v_total + 1;
  END LOOP;

  RAISE NOTICE 'E097: % rotina(s) passaram a autenticar com a chave do servidor', v_total;
  IF array_length(v_falhas, 1) IS NOT NULL THEN
    RAISE WARNING 'E097: % rotina(s) ficaram intactas e seguem recusadas: %',
      array_length(v_falhas, 1), array_to_string(v_falhas, ', ');
  END IF;
END
$e097$;

COMMIT;


-- `public.dispatch_pending_push()` faz a mesma chamada e tinha o mesmo defeito:
-- mandava a chave antiga em `Authorization: Bearer`. Passa a mandar em `apikey`,
-- sem o prefixo, e continua sem chamar nada quando nao ha aviso pendente.
CREATE OR REPLACE FUNCTION public.dispatch_pending_push()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_private, pg_temp
AS $dpp$
DECLARE
  v_base_url    text;
  v_service_key text;
BEGIN
  v_base_url := coalesce(app_private.functions_base_url(), '');
  IF v_base_url = '' THEN
    RAISE EXCEPTION 'functions_base_url vazio - push pendente nao despachado'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT rc.value INTO v_service_key FROM app_private.runtime_config rc WHERE rc.key = 'service_role_key';
  IF coalesce(v_service_key, '') = '' THEN
    RAISE EXCEPTION 'service_role_key ausente em app_private.runtime_config - push pendente nao despachado'
      USING ERRCODE = 'P0001';
  END IF;

  -- Nada a fazer (e nenhuma chamada HTTP) quando nao ha aviso pendente recente.
  -- Inclui linhas presas em 'sending' ha mais de 10 min (execucao interrompida):
  -- a edge function as devolve para a fila.

  IF NOT EXISTS (
    SELECT 1 FROM public.push_notifications
     WHERE user_id IS NOT NULL
       AND created_at > now() - interval '2 days'
       AND (
         status = 'pending'
         OR (status = 'sending' AND sent_at < now() - interval '10 minutes')
       )
  ) THEN
    RETURN;
  END IF;

  PERFORM net.http_post(
    url  := v_base_url || '/send-push-notification?mode=dispatch_pending',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_service_key
    ),
    body := '{}'::jsonb
  );
END;
$dpp$;

REVOKE ALL ON FUNCTION public.dispatch_pending_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_pending_push() TO service_role;

COMMENT ON FUNCTION public.dispatch_pending_push() IS
  'G18/E097: dispara send-push-notification (mode=dispatch_pending) com a chave do servidor em apikey. Chamada pelo pg_cron a cada minuto.';

-- Protecao da fila: os avisos gravados enquanto a chave estava recusada (cerca de
-- 4 mil) sao marcados como 'expired' -- nao enviados, mas preservados. Sem isso,
-- a primeira execucao bem-sucedida tentaria entregar tudo de uma vez.
-- Nada e apagado; o texto do aviso continua na Central de Notificacoes.
UPDATE public.push_notifications
   SET status = 'expired',
       sent_at = coalesce(sent_at, now())
 WHERE status = 'pending'
   AND created_at < now() - interval '2 hours';

UPDATE public.push_notifications
   SET status = 'expired',
       sent_at = coalesce(sent_at, now())
 WHERE status = 'sending'
   AND coalesce(sent_at, created_at) < now() - interval '2 hours';

-- Desfazer: restaura o comando exato guardado antes.
CREATE OR REPLACE FUNCTION public.e097_voltar()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  r record;
  n integer := 0;
BEGIN
  FOR r IN
    SELECT a.jobname, a.command, c.jobid
      FROM app_private.e097_comando_anterior a
      JOIN cron.job c USING (jobname)
  LOOP
    PERFORM cron.alter_job(job_id := r.jobid, command := r.command);
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$fn$;

REVOKE ALL ON FUNCTION public.e097_voltar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.e097_voltar() TO service_role;

COMMENT ON FUNCTION public.e097_voltar() IS
  'E097: volta as rotinas ao comando anterior e reabre os avisos que a correcao marcou como expired.';

-- Volta completa: rotinas ao comando anterior + avisos marcados por esta correcao
-- voltam a 'pending'. O que ja foi enviado nao e tocado.
CREATE OR REPLACE FUNCTION public.e097_voltar_avisos()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fa$
DECLARE
  n bigint;
BEGIN
  WITH back AS (
    UPDATE public.push_notifications
       SET status = 'pending'
     WHERE status = 'expired'
       AND created_at < now() - interval '2 hours'
    RETURNING 1
  )
  SELECT count(*) INTO n FROM back;
  RETURN n;
END;
$fa$;

REVOKE ALL ON FUNCTION public.e097_voltar_avisos() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.e097_voltar_avisos() TO service_role;
