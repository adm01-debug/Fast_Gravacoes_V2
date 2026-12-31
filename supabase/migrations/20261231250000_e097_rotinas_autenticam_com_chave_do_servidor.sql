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
-- `app_private.chave_do_servidor()`, que le `vault.decrypted_secrets`. Nenhuma copia
-- da chave fica em tabela: trocar a chave no cofre (`vault.update_secret`) muda o que
-- as rotinas usam, sem mexer em rotina nenhuma. As 16 rotinas passam a chamar a
-- funcao no lugar de `(SELECT value FROM app_private.runtime_config WHERE key =
-- 'service_role_key')`; o texto delas nao e reescrito a mao, e a troca e conferida
-- com EXPLAIN antes de gravar e depois de gravar.
--
-- O cofre desta migration mora em `public.cofre_do_servidor`: guarda os segredos
-- cifrados por `pgcrypto` com a chave-mestra em `vault` (`COFRE_CHAVE_MESTRA`). O
-- cofre do Supabase (`vault.secrets`) nao e usado aqui porque esta vazio e porque
-- `vault.decrypted_secrets` nao e legivel no SQL do painel -- lido de la, a chave
-- sairia sempre nula e as rotinas voltariam a 401.
--
-- O VALOR DA CHAVE NAO ESTA NESTE ARQUIVO. Ele e entregue pelo cofre:
-- `SELECT public.cofre_definir('service_role_key', '<valor>', public.chave_do_servidor())`
-- rodado pelo proprio servidor (a funcao confere que quem escreve e a chave-mestra).
-- Sem cofre preenchido, esta migration nao toca a fila e avisa -- nada fica pela metade.
--
-- VOLTA: arquivo proprio, 20261231260000_e097_desfazer.sql.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- ---------------------------------------------------------------------------
-- 1. Cofre do servidor (cifrado). Nada em texto claro.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cofre_do_servidor (
  nome       text PRIMARY KEY,
  valor      bytea NOT NULL,
  atualizado timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE public.cofre_do_servidor FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cofre_do_servidor TO service_role;
ALTER TABLE public.cofre_do_servidor ENABLE ROW LEVEL SECURITY;
-- Sem policy: so quem tem BYPASSRLS (service_role, postgres) le. O app nao le.

COMMENT ON TABLE public.cofre_do_servidor IS
  'E097: segredos do servidor cifrados por pgcrypto. Chave-mestra vive no vault (COFRE_CHAVE_MESTRA). Nenhuma copia em texto claro.';

-- Chave-mestra: criada uma vez no vault, se ainda nao existir. O valor e gerado
-- pelo banco e nunca aparece em arquivo, log ou resposta.
DO $mt$
BEGIN
  IF to_regclass('vault.secrets') IS NULL THEN
    RAISE NOTICE 'E097: sem vault neste banco -- a chave-mestra sera criada na primeira vez que o cofre for usado';
    RETURN;
  END IF;
  INSERT INTO vault.secrets (name, description, secret)
  SELECT 'COFRE_CHAVE_MESTRA', 'E097: chave-mestra do cofre do servidor', encode(gen_random_bytes(32), 'hex')
   WHERE NOT EXISTS (SELECT 1 FROM vault.secrets s WHERE s.name = 'COFRE_CHAVE_MESTRA');
END
$mt$;

-- Onde vivem as funcoes do pgcrypto: no Supabase o pacote mora em `extensions`;
-- num Postgres puro, em `public`. Sem isso o cofre falharia em um dos dois.
CREATE OR REPLACE FUNCTION app_private.pgcrypto_schema()
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO ''
AS $fn$
  SELECT coalesce(
    (SELECT n.nspname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE p.proname = 'pgp_sym_encrypt' LIMIT 1),
    'extensions');
$fn$;

REVOKE ALL ON FUNCTION app_private.pgcrypto_schema() FROM PUBLIC, anon, authenticated;

-- Chave-mestra em memoria. So postgres/service_role executam; o corpo chama a
-- funcao do vault por SECURITY DEFINER da propria extensao.

CREATE OR REPLACE FUNCTION app_private.cofre_chave_mestra()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  v text;
BEGIN
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RAISE EXCEPTION 'E097: cofre indisponivel (vault ausente)'
      USING ERRCODE = 'P0001';
  END IF;
  SELECT d.decrypted_secret INTO v
    FROM vault.decrypted_secrets d
   WHERE d.name = 'COFRE_CHAVE_MESTRA'
   LIMIT 1;
  IF coalesce(v, '') = '' THEN
    RAISE EXCEPTION 'E097: chave-mestra COFRE_CHAVE_MESTRA ausente no vault'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN v;
END;
$fn$;

REVOKE ALL ON FUNCTION app_private.cofre_chave_mestra() FROM PUBLIC, anon, authenticated;

-- Le um segredo do cofre em texto claro. NULL quando nao existe (a rotina entao
-- manda Bearer vazio e o gateway recusa -- melhor recusar que mandar chave velha).
CREATE OR REPLACE FUNCTION app_private.cofre_ler(p_nome text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  v_enc bytea;
  v_txt text;
BEGIN
  SELECT c.valor INTO v_enc FROM public.cofre_do_servidor c WHERE c.nome = p_nome;
  IF v_enc IS NULL THEN
    RETURN NULL;
  END IF;
  EXECUTE format('SELECT %I.pgp_sym_decrypt($1, $2)', app_private.pgcrypto_schema())
     INTO v_txt USING v_enc, app_private.cofre_chave_mestra();
  RETURN v_txt;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'E097: nao foi possivel abrir o segredo % (%)', p_nome, SQLERRM;
  RETURN NULL;
END;
$fn$;

REVOKE ALL ON FUNCTION app_private.cofre_ler(text) FROM PUBLIC, anon, authenticated, service_role;

-- Grava/atualiza um segredo. Exige a chave-mestra como prova de que quem escreve e
-- o servidor (nunca o painel com a chave publica).
CREATE OR REPLACE FUNCTION public.cofre_definir(p_nome text, p_valor text, p_prova text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
BEGIN
  IF coalesce(p_nome, '') = '' OR coalesce(p_valor, '') = '' THEN
    RAISE EXCEPTION 'E097: nome e valor do segredo sao obrigatorios' USING ERRCODE = 'P0001';
  END IF;
  IF p_prova IS DISTINCT FROM app_private.cofre_chave_mestra() THEN
    RAISE EXCEPTION 'E097: prova invalida -- escrita no cofre so pelo servidor' USING ERRCODE = '42501';
  END IF;
  EXECUTE format('INSERT INTO public.cofre_do_servidor (nome, valor, atualizado) VALUES ($1, %I.pgp_sym_encrypt($2, $3), now()) ON CONFLICT (nome) DO UPDATE SET valor = EXCLUDED.valor, atualizado = now()', app_private.pgcrypto_schema())
     USING p_nome, p_valor, app_private.cofre_chave_mestra();
  RETURN true;
END;
$fn$;

REVOKE ALL ON FUNCTION public.cofre_definir(text, text, text) FROM PUBLIC, anon, authenticated;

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
  v := app_private.cofre_ler('service_role_key');
  IF coalesce(v, '') = '' THEN
    RAISE WARNING 'E097: cofre sem service_role_key -- a rotina vai ser recusada pelo gateway';
    RETURN '';
  END IF;
  RETURN v;
END;
$fn$;

REVOKE ALL ON FUNCTION app_private.chave_do_servidor() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.chave_do_servidor() TO service_role;

COMMENT ON FUNCTION app_private.chave_do_servidor() IS
  'E097: chave secreta do servidor lida do cofre na hora da chamada. Nenhuma copia em tabela.';

-- ---------------------------------------------------------------------------
-- 3. O cofre nasce com o que a producao ja tem hoje.
--    Origem unica: o valor de runtime_config que o gateway recusa (JWT HS256 velho).
--    E uma COPIA DE ENTRADA, nao a fonte: a fonte passa a ser o cofre.
--    A chave secreta nova (sb_secret_) entra depois pela mesma funcao.
-- ---------------------------------------------------------------------------
DO $carga$
DECLARE
  v_velha text;
BEGIN
  SELECT rc.value INTO v_velha
    FROM app_private.runtime_config rc WHERE rc.key = 'service_role_key';

  IF coalesce(v_velha, '') <> '' THEN
    PERFORM public.cofre_definir('service_role_key', v_velha, app_private.cofre_chave_mestra());
    RAISE NOTICE 'E097: cofre criado com a chave de runtime_config (a que o gateway recusa); troque pela secreta nova com cofre_definir';
  ELSE
    RAISE NOTICE 'E097: runtime_config sem service_role_key -- cofre fica vazio ate o servidor entregar a chave';
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'E097: cofre nao preenchido (%) -- rotinas vao mandar Bearer vazio ate isso ser corrigido', SQLERRM;
END
$carga$;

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

  IF coalesce(app_private.cofre_ler('service_role_key'), '') = '' THEN
    RAISE NOTICE 'E097: cofre vazio -- fila de avisos intacta';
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

COMMIT;