-- Rotinas agendadas: devolve o corpo e o tempo limite que se perderam em 27/12/2026.
--
-- CAUSA: a versao antiga da 20261219220000 foi aplicada em producao as 14h08. Ela trocou o comando
-- de 16 rotinas para chamar app_private.enfileirar_cron, que nao existia, e descartou o corpo e o
-- tempo limite do pedido. A 20261231215000, logo antes desta, cria a funcao. Nas outras 12 o que se
-- perdeu era igual ao padrao da funcao (corpo vazio, 5 segundos). Nestas 4, nao:
--   * send-email-report-daily, -weekly e -monthly: sem report_type a funcao nao sabe qual relatorio;
--   * operator-achievements-daily: o limite de 120 s cairia para 5 s.
-- Valores conferidos no historico do proprio agendador (cron.job_run_details) e, na mensal, que
-- ainda nao rodou, no comando de producao guardado em 26/12.
--
-- So mexe em rotina que chama o enfileirador e esta sem corpo: banco criado do zero, onde nada se
-- perdeu, passa direto. Idempotente. Horario e situacao (ligada ou nao) nao mudam. Nada e apagado.
--
-- VOLTA: nao ha o que voltar; sem isto as quatro rotinas mandam o pedido errado.

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rotinas$
DECLARE
  r       record;
  v_novo  text;
  v_ruins text;
BEGIN
  -- Banco sem pg_cron (ensaio do zero na CI, banco local): nao ha rotina para acertar.
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job') THEN
    RETURN;
  END IF;

  FOR r IN
    SELECT c.jobid, c.jobname, c.command, f.falta
      FROM cron.job c
      JOIN (VALUES
        ('send-email-report-daily',     $$body := '{"report_type": "daily"}'::jsonb$$),
        ('send-email-report-weekly',    $$body := '{"report_type": "weekly"}'::jsonb$$),
        ('send-email-report-monthly',   $$body := '{"report_type": "monthly"}'::jsonb$$),
        ('operator-achievements-daily', $$body := '{}'::jsonb, timeout_milliseconds := 120000$$)
      ) AS f(nome, falta) ON f.nome = c.jobname
     WHERE c.command LIKE '%app_private.enfileirar_cron(%'
       AND c.command NOT LIKE '%body :=%'
  LOOP
    -- O pedido e a ultima coisa do comando: o que falta entra antes do parentese final.
    v_novo := regexp_replace(r.command, '\)\s*;?\s*$', '') || ', ' || r.falta || ')';
    BEGIN
      EXECUTE 'EXPLAIN ' || v_novo;          -- confere sem executar
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'rotina % ficaria invalida, nada foi alterado: %', r.jobname, SQLERRM;
    END;
    PERFORM cron.alter_job(job_id := r.jobid, command := v_novo);
    RAISE NOTICE 'rotina % recuperou: %', r.jobname, r.falta;
  END LOOP;

  -- Prova final: toda rotina do enfileirador esta com um comando que o banco aceita.
  FOR r IN SELECT jobname, command FROM cron.job WHERE command LIKE '%app_private.enfileirar_cron(%' LOOP
    BEGIN
      EXECUTE 'EXPLAIN ' || r.command;
    EXCEPTION WHEN OTHERS THEN
      v_ruins := concat_ws(', ', v_ruins, r.jobname);
    END;
  END LOOP;
  IF v_ruins IS NOT NULL THEN
    RAISE EXCEPTION 'rotinas que continuam com comando invalido: %', v_ruins;
  END IF;
END
$rotinas$;

COMMIT;
