-- VOLTA de 20261231250000_e097_rotinas_autenticam_com_chave_do_servidor.sql
--
-- Desfaz a E097 na ordem inversa da aplicacao:
--   1. rotinas do pg_cron voltam ao comando EXATO guardado antes da correcao
--      (app_private.e097_comando_anterior); rotina cujo original nao foi guardado
--      fica intacta -- nunca reescreve no escuro;
--   2. avisos que a correcao marcou como 'expired' voltam a 'pending';
--   3. `public.dispatch_pending_push()` volta ao corpo da migration
--      20261209164000_g18_despacha_push_pendente.sql (cabecalho 'Authorization:
--      Bearer ', que e o estado anterior a E097);
--   4. as funcoes de apoio da correcao caem.
--
-- NAO APAGA DADO: `push_notifications` volta ao estado anterior e as linhas da
-- guarda continuam la. Nenhuma tabela nem coluna e retirada, por isso nao ha
-- checagem de "vazia" aqui.

BEGIN;

DO $volta$
DECLARE
  r         record;
  n_rotinas integer := 0;
  n_avisos  bigint  := 0;
BEGIN
  IF to_regclass('app_private.e097_comando_anterior') IS NOT NULL THEN
    IF to_regprocedure('public.e097_voltar()') IS NOT NULL THEN
      n_rotinas := public.e097_voltar();
    ELSE
      FOR r IN SELECT a.jobname, a.command, c.jobid
                 FROM app_private.e097_comando_anterior a
                 JOIN cron.job c USING (jobname)
      LOOP
        PERFORM cron.alter_job(job_id := r.jobid, command := r.command);
        n_rotinas := n_rotinas + 1;
      END LOOP;
    END IF;
  ELSE
    RAISE NOTICE 'E097 volta: sem a guarda, as rotinas ficam como estao';
  END IF;

  IF to_regprocedure('public.e097_voltar_avisos()') IS NOT NULL THEN
    n_avisos := public.e097_voltar_avisos();
  ELSE
    UPDATE public.push_notifications
       SET status = 'pending'
     WHERE status = 'expired'
       AND created_at < now() - interval '2 hours';
    GET DIAGNOSTICS n_avisos = ROW_COUNT;
  END IF;

  RAISE NOTICE 'E097 volta: % rotina(s) restaurada(s), % aviso(s) reaberto(s)', n_rotinas, n_avisos;
END
$volta$;

-- 3. corpo anterior, copiado da G18 (20261209164000)
CREATE OR REPLACE FUNCTION public.dispatch_pending_push()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_private, pg_temp
AS $$
DECLARE
  v_base_url text;
  v_service_key text;
BEGIN
  v_base_url := coalesce(app_private.functions_base_url(), '');
  IF v_base_url = '' THEN
    RAISE EXCEPTION 'functions_base_url vazio — push pendente nao despachado'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT rc.value INTO v_service_key FROM app_private.runtime_config rc WHERE rc.key = 'service_role_key';
  IF coalesce(v_service_key, '') = '' THEN
    RAISE EXCEPTION 'service_role_key ausente em app_private.runtime_config — push pendente nao despachado'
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
    url := v_base_url || '/send-push-notification?mode=dispatch_pending',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_service_key
    ),
    body := '{}'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_pending_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_pending_push() TO service_role;

COMMENT ON FUNCTION public.dispatch_pending_push() IS
  'G18: dispara a edge function send-push-notification (mode=dispatch_pending) para as linhas pending de push_notifications. Chamada pelo pg_cron a cada minuto.';

-- 4. funcoes de apoio da correcao. A tabela de guarda so sai se estiver vazia:
--    se houver linha, fica (o dado e a prova do comando anterior e nao se apaga).
DROP FUNCTION IF EXISTS public.e097_voltar_avisos();
DROP FUNCTION IF EXISTS public.e097_voltar();
DROP FUNCTION IF EXISTS app_private.e097_reescrever(text);

DO $guarda$
BEGIN
  IF to_regclass('app_private.e097_comando_anterior') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM app_private.e097_comando_anterior) THEN
    DROP TABLE app_private.e097_comando_anterior;
  END IF;
END
$guarda$;

COMMIT;