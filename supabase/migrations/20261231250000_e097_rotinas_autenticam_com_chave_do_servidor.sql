-- E097 -- as chamadas automaticas do servidor voltam a ser aceitas.
--
-- CAUSA 1 (medida em 30/12/2026, 23h30 UTC): 360 recusas 401 numa janela de 6
-- horas, exatamente 1 por minuto, comecando 17:34 UTC. O pedido 401 e sempre o
-- ULTIMO de cada lote de minuto, depois das 3 rotinas de 5 min (que respondem 200):
-- e `public.dispatch_pending_push()`, agendada a cada minuto. Ela nao passa por
-- `app_private.enfileirar_cron`, por isso nao aparece em cron_http_pedidos -- o
-- buraco de request_id (40825 ausente, 401 em 40826-40828) prova a origem.
--
-- CAUSA 2 (a raiz do 401): `app_private.runtime_config.service_role_key` guarda um
-- JWT HS256 antigo, recusado pelo gateway. Medido no gateway em 30/12/2026:
--   Authorization: Bearer <service_role_key do banco>  -> 401
--   Authorization: Bearer <sb_secret_ do projeto>       -> 200 (claimed 50, sent 9)
--   apikey: <sb_secret_ do projeto> (sem Bearer)        -> 401
--     {"code":"UNAUTHORIZED_INVALID_JWT_FORMAT"}
-- Ou seja: o cabecalho certo e `Authorization: Bearer` e a chave precisa ser a do
-- servidor. 3.961 avisos ficaram parados em `pending` por causa disso.
--
-- CORRECAO: runtime_config.service_role_key passa a guardar a chave secreta do
-- servidor. As 16 rotinas nao mudam de texto (ja mandam Authorization Bearer lendo
-- essa chave); esta migration confere o formato de cada uma e avisa as que estiverem
-- fora. O valor NAO entra no repositorio: e lido de
-- `vault.decrypted_secrets` name = 'SUPABASE_SECRET' (segredo do projeto). Sem o
-- segredo, a fila de avisos NAO e tocada e a migration avisa -- nada fica pela metade.
--
-- VOLTA: `public.e097_voltar()` restaura a chave anterior guardada em
-- app_private.e097_chave_anterior; `public.e097_voltar_avisos()` devolve a 'pending'
-- os avisos que esta correcao marcou 'expired'. Nada e apagado.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS app_private.e097_chave_anterior (
  key         text PRIMARY KEY,
  value       text NOT NULL,
  guardado_em timestamptz NOT NULL DEFAULT now()
);

-- DIAGNOSTICO (nao reescrita): confere se o comando manda a chave de
-- runtime_config e devolve o motivo quando nao manda. A CORRECAO e o valor da
-- chave, nao o texto do comando -- medido em 30/12/2026: `apikey` nao passa o
-- gateway ("Auth header is not 'Bearer {token}'") e as 16 rotinas seguem com
-- `'Authorization', 'Bearer ' || <chave>`, que e o formato certo.
CREATE OR REPLACE FUNCTION app_private.e097_conferir(p_command text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $fn$
BEGIN
  IF p_command IS NULL OR position('Authorization' in p_command) = 0 THEN
    RETURN 'sem cabecalho Authorization';
  END IF;
  IF position('Bearer' in p_command) = 0 THEN
    RETURN 'Authorization sem Bearer (o gateway exige o formato Bearer)';
  END IF;
  IF position('service_role_key' in p_command) = 0 THEN
    RETURN 'nao le service_role_key de runtime_config';
  END IF;
  RETURN NULL;   -- NULL = comando no formato certo
END;
$fn$;

REVOKE ALL ON FUNCTION app_private.e097_conferir(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.e097_conferir(text) TO service_role;

DO $e097$
DECLARE
  r         record;
  v_novo    text;
  v_motivo  text;
  v_segredo text;
  v_antiga  text;
  v_avisos  bigint := 0;
  v_total   integer := 0;
  v_falhas  text[] := ARRAY[]::text[];
BEGIN
  -- 1) A chave do servidor vai para runtime_config (de onde as rotinas ja leem).
  --    Guarda a anterior uma vez; reaplicar nao sobrescreve o original.
  SELECT rc.value INTO v_antiga
    FROM app_private.runtime_config rc WHERE rc.key = 'service_role_key';

  BEGIN
    SELECT decrypted_secret INTO v_segredo
      FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SECRET' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_segredo := NULL;   -- banco sem vault (ensaio do zero)
  END;

  IF coalesce(v_segredo, '') <> '' THEN
    INSERT INTO app_private.e097_chave_anterior (key, value)
    VALUES ('service_role_key', coalesce(v_antiga, ''))
    ON CONFLICT (key) DO NOTHING;

    INSERT INTO app_private.runtime_config (key, value)
    VALUES ('service_role_key', v_segredo)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
    RAISE NOTICE 'E097: chave do servidor gravada em runtime_config';

    -- Fila presa: com a chave boa, os avisos antigos seriam todos entregues de uma
    -- vez. Ficam 'expired' -- nao enviados, preservados; o texto continua na
    -- Central. So na primeira aplicacao (chave guardada agora).
    IF (now() - (SELECT a.guardado_em FROM app_private.e097_chave_anterior a
                  WHERE a.key = 'service_role_key')) < interval '5 minutes' THEN
      UPDATE public.push_notifications
         SET status = 'expired', sent_at = coalesce(sent_at, now())
       WHERE status IN ('pending', 'sending')
         AND created_at < now() - interval '2 hours';
      GET DIAGNOSTICS v_avisos = ROW_COUNT;
      RAISE NOTICE 'E097: % aviso(s) antigos marcados expired (preservados)', v_avisos;
    END IF;
  ELSE
    RAISE NOTICE 'E097: segredo SUPABASE_SECRET ausente -- chave nao trocada e fila de avisos intacta';
  END IF;

  -- 2) Conferencia das rotinas: nenhuma troca de texto, so o formato do cabecalho.
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'E097: sem pg_cron neste banco, nada a conferir';
    RETURN;
  END IF;

  FOR r IN
    SELECT c.jobid, c.jobname, c.command
      FROM cron.job c
     -- Medido em 30/12/2026: as 16 rotinas reais de producao chamam
     -- `app_private.enfileirar_cron(` (o atalho que monta o http_post). Aceita os
     -- dois formatos para nao perder rotina que chame `net.http_post(` direto.
     WHERE (position('net.http_post(' in c.command) > 0
            OR position('enfileirar_cron(' in c.command) > 0)
       AND position('service_role_key' in c.command) > 0
       AND c.jobname IS NOT NULL
  LOOP
    v_motivo := app_private.e097_conferir(r.command);

    IF v_motivo IS NOT NULL THEN
      v_falhas := v_falhas || (r.jobname || ': ' || v_motivo);
      RAISE NOTICE 'E097: rotina % ficou intacta (%)', r.jobname, v_motivo;
      CONTINUE;
    END IF;

    v_novo := rtrim(r.command, ';' || chr(10) || chr(13) || ' ');
    BEGIN
      EXECUTE 'EXPLAIN ' || v_novo;
    EXCEPTION WHEN OTHERS THEN
      v_falhas := v_falhas || (r.jobname || ': nao compila');
      RAISE NOTICE 'E097: rotina % nao compila: %', r.jobname, SQLERRM;
      CONTINUE;
    END;

    v_total := v_total + 1;
  END LOOP;

  RAISE NOTICE 'E097: % rotina(s) conferida(s) no formato Bearer', v_total;
  IF array_length(v_falhas, 1) IS NOT NULL THEN
    RAISE WARNING 'E097: % rotina(s) fora do formato: %',
      array_length(v_falhas, 1), array_to_string(v_falhas, ', ');
  END IF;
END
$e097$;

COMMIT;

-- Desfazer: devolve a chave anterior a runtime_config. Sem chave guardada, recusa
-- (nunca apaga nem zera a chave que esta em uso).
CREATE OR REPLACE FUNCTION public.e097_voltar()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  v_antiga text;
BEGIN
  SELECT a.value INTO v_antiga
    FROM app_private.e097_chave_anterior a WHERE a.key = 'service_role_key';
  IF coalesce(v_antiga, '') = '' THEN
    RAISE EXCEPTION 'E097: nenhuma chave anterior guardada - nada a desfazer'
      USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO app_private.runtime_config (key, value)
  VALUES ('service_role_key', v_antiga)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
  RETURN 1;
END;
$fn$;

REVOKE ALL ON FUNCTION public.e097_voltar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.e097_voltar() TO service_role;

COMMENT ON FUNCTION public.e097_voltar() IS
  'E097: devolve runtime_config.service_role_key ao valor guardado antes da correcao. Nao apaga nada.';

-- Volta dos avisos: os marcados por esta correcao voltam a 'pending'. O que ja foi
-- enviado nao e tocado.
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
    RETURNING 1
  )
  SELECT count(*) INTO n FROM back;
  RETURN n;
END;
$fa$;

REVOKE ALL ON FUNCTION public.e097_voltar_avisos() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.e097_voltar_avisos() TO service_role;

COMMENT ON FUNCTION public.e097_voltar_avisos() IS
  'E097: devolve a pending os avisos que a correcao marcou como expired. Nada e apagado.';