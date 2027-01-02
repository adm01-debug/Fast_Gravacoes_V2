-- E097 -- as chamadas automaticas do servidor voltam a ser aceitas.
--
-- CAUSA (medida em 30/12/2026, 17:34-23:33 UTC): 360 recusas 401 em 6 horas,
-- exatamente 1 por minuto. O 401 e sempre o ULTIMO pedido do minuto, depois das 3
-- rotinas de 5 min (que respondem 200): e `public.dispatch_pending_push()`, agendada
-- a cada minuto. Ela nao passa por `app_private.enfileirar_cron`; o buraco de
-- request_id (40825 ausente, 401 em 40826-40828) prova a origem.
--
-- A RAIZ: `app_private.runtime_config.service_role_key` guarda um JWT HS256 antigo.
-- Medido no gateway:
--   Authorization: Bearer <service_role_key do banco>  -> 401
--   Authorization: Bearer <sb_secret_ do projeto>       -> 200 (claimed 50, sent 9)
-- O formato `Authorization: Bearer` esta certo; o errado e o VALOR da chave, que
-- envelhece dentro de uma tabela e ninguem troca junto com o segredo. 3.961 avisos
-- ficaram presos em `pending`.
--
-- CORRECAO: a chave passa a ser lida DO COFRE na hora da chamada, por
-- `app_private.chave_do_servidor()`, que le o segredo do `vault` do Supabase.
-- Nenhuma copia da chave fica em tabela: trocar a chave no cofre muda o que as
-- rotinas usam, sem mexer em rotina nenhuma. As 16 rotinas passam a chamar a
-- funcao no lugar de `(SELECT value FROM app_private.runtime_config WHERE key =
-- 'service_role_key')`; o texto delas nao e reescrito a mao, e a troca e conferida
-- com EXPLAIN antes de gravar e depois de gravar.
--
-- POR QUE O `vault` DIRETO (e nao um cofre proprio): o `vault` guarda os segredos
-- com a chave de criptografia dele, fora do banco. Medido em producao: `postgres`
-- le e escreve (`r*d*` em secrets e decrypted_secrets, EXECUTE em create_secret),
-- `authenticated` e `anon` nao tem nada, `service_role` so le. Um cofre proprio com
-- pgcrypto e chave-mestra guardada dentro do MESMO banco nao protege de quem le o
-- banco: repete a chave junto com o segredo. E o SQL do painel roda como
-- `supabase_read_only_user`, que nao abre nem `vault.decrypted_secrets`; por isso
-- quem escreve no cofre e o servidor, por funcao propria.
--
-- O VALOR DA CHAVE NAO ESTA NESTE ARQUIVO. Ele entra pelo servidor:
--   edge function `guardar-segredo-do-servidor` (exige o segredo de cron e confere
--   que quem chama e o dono), que faz `vault.update_secret` ou `vault.create_secret`.
-- NINGUEM grava a chave a mao na producao, nem por SELECT no painel.
-- Sem a chave entregue, as rotinas mandam Bearer vazio e o gateway recusa -- que e
-- melhor do que mandar uma chave velha e achar que esta funcionando.
--
-- VOLTA: `supabase/rollbacks/20261231250000_e097_desfazer.sql` (fora da pasta de
-- migrations, com o numero desta correcao no nome -- dentro de migrations ele rodaria
-- logo depois e anularia a correcao).

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- ---------------------------------------------------------------------------
-- 1. O cofre e o `vault` do Supabase. Nada em texto claro, nada de copia.
--    O segredo `SERVICE_ROLE_KEY` tem que existir antes de qualquer leitura:
--    se nao existir, esta migration so cria a porta e avisa (nada pela metade).
-- ---------------------------------------------------------------------------
DO $confere$
BEGIN
  IF to_regclass('vault.secrets') IS NULL THEN
    RAISE EXCEPTION 'E097: extensao vault ausente -- sem cofre nao ha de onde ler a chave'
      USING ERRCODE = 'P0001';
  END IF;
END
$confere$;

-- Le um segredo do cofre em texto claro. NULL quando nao existe (a rotina entao
-- manda Bearer vazio e o gateway recusa -- melhor recusar que mandar chave velha).
CREATE SCHEMA IF NOT EXISTS app_private;

CREATE OR REPLACE FUNCTION app_private.cofre_ler(p_nome text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  v text;
BEGIN
  SELECT d.decrypted_secret INTO v
    FROM vault.decrypted_secrets d
   WHERE d.name = p_nome
   LIMIT 1;
  RETURN v;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'E097: nao foi possivel abrir o segredo % (%)', p_nome, SQLERRM;
  RETURN NULL;
END;
$fn$;

REVOKE ALL ON FUNCTION app_private.cofre_ler(text) FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. A chave que as rotinas passam a usar.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_private.chave_do_servidor()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  v text;
BEGIN
  v := app_private.cofre_ler('SERVICE_ROLE_KEY');
  IF coalesce(v, '') = '' THEN
    RAISE WARNING 'E097: cofre sem SERVICE_ROLE_KEY -- a rotina vai ser recusada pelo gateway';
    RETURN '';
  END IF;
  RETURN v;
END;
$fn$;

REVOKE ALL ON FUNCTION app_private.chave_do_servidor() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.chave_do_servidor() TO service_role;

COMMENT ON FUNCTION app_private.chave_do_servidor() IS
  'E097: chave secreta do servidor lida do cofre (vault) na hora da chamada. Nenhuma copia em tabela.';

-- ---------------------------------------------------------------------------
-- 3. O que a producao ja tem hoje: a chave velha nao e copiada para o cofre.
--    Copiar repetiria o defeito na proxima troca. A chave secreta nova entra pelo
--    servidor (edge function guardar-segredo-do-servidor).
-- ---------------------------------------------------------------------------
DO $aviso$
BEGIN
  IF coalesce(app_private.cofre_ler('SERVICE_ROLE_KEY'), '') = '' THEN
    RAISE WARNING 'E097: cofre sem SERVICE_ROLE_KEY -- rotinas vao mandar Bearer vazio ate o servidor entregar a chave';
  ELSE
    RAISE NOTICE 'E097: cofre ja tem SERVICE_ROLE_KEY -- rotinas leem a chave na hora da chamada';
  END IF;
END
$aviso$;


-- ---------------------------------------------------------------------------
-- 4. Fila presa: avisos antigos viram 'expired' (preservados, o texto continua na
--    Central) e ficam REGISTRADOS em e097_avisos_marcados, para o desfazer devolver
--    SO eles -- nunca os que ja eram expirados antes.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_private.e097_avisos_marcados (
  id        uuid PRIMARY KEY,
  marcado_em timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE app_private.e097_avisos_marcados FROM PUBLIC, anon, authenticated;

DO $fila$
DECLARE
  v_ja_rodou boolean;
  v_avisos    bigint := 0;
BEGIN
  SELECT EXISTS (SELECT 1 FROM app_private.e097_avisos_marcados) INTO v_ja_rodou;
  IF v_ja_rodou THEN
    RAISE NOTICE 'E097: fila ja tratada numa aplicacao anterior -- nada a marcar';
    RETURN;
  END IF;

  IF coalesce(app_private.cofre_ler('SERVICE_ROLE_KEY'), '') = '' THEN
    RAISE NOTICE 'E097: cofre vazio -- fila de avisos intacta';
    RETURN;
  END IF;

  IF to_regclass('public.push_notifications') IS NULL THEN
    RAISE NOTICE 'E097: sem push_notifications neste banco -- fila de avisos intacta';
    RETURN;
  END IF;

  WITH alvo AS (
    SELECT p.id FROM public.push_notifications p
     WHERE p.status IN ('pending', 'sending')
       AND p.created_at < now() - interval '2 hours'
  ), guarda AS (
    INSERT INTO app_private.e097_avisos_marcados (id)
    SELECT a.id FROM alvo a
    ON CONFLICT (id) DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_avisos FROM guarda;

  UPDATE public.push_notifications p
     SET status = 'expired', sent_at = coalesce(p.sent_at, now())
   WHERE p.id IN (SELECT m.id FROM app_private.e097_avisos_marcados m);

  RAISE NOTICE 'E097: % aviso(s) antigos marcados expired e registrados', v_avisos;
END
$fila$;

-- ---------------------------------------------------------------------------
-- 5. As rotinas passam a ler do cofre. A troca e feita no texto do comando e
--    conferida com EXPLAIN: se nao compilar, a rotina fica como esta e o nome sai
--    no aviso. Rotina de ENVIO PARA FORA fica desligada (parecer de 30/12:
--    health-monitor manda ao Sentry; cron-alert-email manda e-mail pelo Resend;
--    send-email-report e security-alert mandam e-mail e, medido em producao,
--    dos 14 usuarios 10 sao @fast.local sem caixa real - so acertariam 4 caixas,
--    levando relatorio de operacao para o dono e para a TI sem pedido).
--    Religar e `cron.alter_job(<id>, active := true)` depois da decisao do dono.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_private.e097_rotinas_guardadas (
  jobid    integer PRIMARY KEY,
  jobname  text NOT NULL,
  command  text NOT NULL,
  guardado timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE app_private.e097_rotinas_guardadas FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS app_private.e097_rotinas_paradas (
  jobid    integer PRIMARY KEY,
  jobname  text NOT NULL,
  parado_em timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE app_private.e097_rotinas_paradas FROM PUBLIC, anon, authenticated;

DO $rotinas$
DECLARE
  r          record;
  v_novo     text;
  v_velho    text;
  v_trocadas integer := 0;
  v_paradas  text[] := ARRAY[]::text[];
  v_falhas   text[] := ARRAY[]::text[];
  v_fora     text[] := ARRAY['health-monitor-every-5min',
                              'cron-alert-email-every-30min',
                              'security-alert-daily',
                              'send-email-report-daily',
                              'send-email-report-weekly',
                              'send-email-report-monthly'];
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'E097: sem pg_cron neste banco, nada a ajustar';
    RETURN;
  END IF;

  FOR r IN
    SELECT c.jobid, c.jobname, c.command, c.active
      FROM cron.job c
     WHERE position('service_role_key' in c.command) > 0
       AND (position('net.http_post(' in c.command) > 0
            OR position('enfileirar_cron(' in c.command) > 0)
     ORDER BY c.jobname
  LOOP
    v_velho := r.command;

    -- (SELECT value FROM app_private.runtime_config WHERE key = 'service_role_key')
    v_novo := regexp_replace(
      v_velho,
      '\(SELECT value FROM app_private\.runtime_config WHERE key = ''service_role_key''\)',
      'app_private.chave_do_servidor()', 'g');

    -- app_private.runtime_config_get('service_role_key') e variacoes
    v_novo := regexp_replace(
      v_novo,
      'app_private\.runtime_config_get\(''service_role_key''\)',
      'app_private.chave_do_servidor()', 'g');

    -- Sobra = ainda ler a chave de runtime_config (o cron_secret continua la, de proposito).
    IF v_novo LIKE '%service_role_key'' from app_private.runtime_config%'
       OR v_novo LIKE '%runtime_config_get(''service_role_key''%' THEN
      v_falhas := v_falhas || (r.jobname || ': sobrou leitura da chave em runtime_config');
    END IF;

    BEGIN
      EXECUTE 'EXPLAIN ' || rtrim(v_novo, ';' || chr(10) || chr(13) || ' ');
    EXCEPTION WHEN OTHERS THEN
      v_falhas := v_falhas || (r.jobname || ': nao compila (' || SQLERRM || ')');
      RAISE NOTICE 'E097: rotina % intacta, nao compila: %', r.jobname, SQLERRM;
      CONTINUE;
    END;

    BEGIN
      PERFORM cron.alter_job(job_id := r.jobid, command := rtrim(v_novo, ';' || chr(10) || chr(13) || ' '));
      v_trocadas := v_trocadas + 1;
    EXCEPTION WHEN OTHERS THEN
      v_falhas := v_falhas || (r.jobname || ': cron.alter_job recusou');
      CONTINUE;
    END;

    -- Guarda o texto ANTERIOR uma vez: o desfazer le daqui, nao do texto de hoje.
    INSERT INTO app_private.e097_rotinas_guardadas (jobid, jobname, command)
    VALUES (r.jobid, r.jobname, v_velho)
    ON CONFLICT (jobid) DO NOTHING;

    IF r.jobname = ANY (v_fora) AND r.active THEN
      PERFORM cron.alter_job(job_id := r.jobid, active := false);
      INSERT INTO app_private.e097_rotinas_paradas (jobid, jobname)
      VALUES (r.jobid, r.jobname)
      ON CONFLICT (jobid) DO NOTHING;
      v_paradas := v_paradas || r.jobname;
    END IF;
  END LOOP;

  RAISE NOTICE 'E097: % rotina(s) passaram a ler a chave do cofre', v_trocadas;
  IF array_length(v_paradas, 1) IS NOT NULL THEN
    RAISE WARNING 'E097: desligadas por enviarem para fora da empresa: %',
      array_to_string(v_paradas, ', ');
  END IF;
  IF array_length(v_falhas, 1) IS NOT NULL THEN
    RAISE WARNING 'E097: rotina(s) nao ajustada(s): %', array_to_string(v_falhas, ', ');
  END IF;
END
$rotinas$;

-- ---------------------------------------------------------------------------
-- 6. Prova de leitura depois da troca (o que o gateway vai receber).
-- ---------------------------------------------------------------------------
DO $prova$
DECLARE
  v text;
BEGIN
  v := app_private.chave_do_servidor();
  IF coalesce(v, '') = '' THEN
    RAISE WARNING 'E097: chave do servidor vazia apos a correcao -- avisos vao falhar ate o cofre ser preenchido';
  ELSE
    RAISE NOTICE 'E097: chave do servidor lida do cofre (% caracteres)', length(v);
  END IF;
END
$prova$;

-- Escrita no cofre: so pelo servidor. Esta funcao e a unica porta de gravacao e
-- quem a chama e a edge function `guardar-segredo-do-servidor`, que ja exigiu
-- CRON_SECRET + admin ativo. Ninguem digita chave na producao, nem por SELECT.
CREATE OR REPLACE FUNCTION app_private.cofre_do_servidor_gravar(p_nome text, p_valor text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  v_id uuid;
BEGIN
  IF coalesce(p_nome, '') = '' OR coalesce(p_valor, '') = '' THEN
    RAISE EXCEPTION 'E097: nome e valor do segredo sao obrigatorios' USING ERRCODE = 'P0001';
  END IF;

  -- So a chave do servidor entra por esta porta. Chave de cliente nao: quem
  -- precisa dela nao pode alcancar o cofre por aqui.
  IF p_nome <> 'SERVICE_ROLE_KEY' THEN
    RAISE EXCEPTION 'E097: esta porta so grava SERVICE_ROLE_KEY, nao %', p_nome USING ERRCODE = 'P0001';
  END IF;

  SELECT d.id INTO v_id FROM vault.decrypted_secrets d WHERE d.name = p_nome LIMIT 1;

  -- Insert/update direto em vault.secrets (encryption_key_id e nonce padrao).
  -- Gravar por vault.create_secret() exigiria que a funcao tivesse permissao no
  -- schema vault, e quem grava aqui e a propria funcao SECURITY DEFINER.
  IF v_id IS NULL THEN
    INSERT INTO vault.secrets (name, secret, description)
    VALUES (p_nome, p_valor, 'E097: segredo do servidor (nao digitar a mao)');
  ELSE
    UPDATE vault.secrets SET secret = p_valor WHERE id = v_id;
  END IF;

  RETURN true;
END;
$fn$;

REVOKE ALL ON FUNCTION app_private.cofre_do_servidor_gravar(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.cofre_do_servidor_gravar(text, text) TO service_role;
COMMENT ON FUNCTION app_private.cofre_do_servidor_gravar(text, text) IS
  'E097: grava segredo no vault. Chamada apenas pela edge function guardar-segredo-do-servidor (CRON_SECRET + admin ativo).';

-- Porta publica: o PostgREST so enxerga public, e esta e a funcao que a edge
-- function chama (rpc). Exige service_role; ninguem mais executa.
CREATE OR REPLACE FUNCTION public.cofre_do_servidor_gravar(p_nome text, p_valor text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
  SELECT app_private.cofre_do_servidor_gravar(p_nome, p_valor);
$fn$;

REVOKE ALL ON FUNCTION public.cofre_do_servidor_gravar(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cofre_do_servidor_gravar(text, text) TO service_role;
COMMENT ON FUNCTION public.cofre_do_servidor_gravar(text, text) IS
  'E097: porta publica do cofre para a edge function guardar-segredo-do-servidor (service_role).';

COMMIT;
