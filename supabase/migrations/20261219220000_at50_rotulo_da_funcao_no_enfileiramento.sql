-- AT.50: o monitor de cron deixa de depender da fila do pg_net para saber
-- qual funcao respondeu o que.
--
-- Causa medida: `net._http_response` guarda apenas id/status/corpo/tempo; a
-- URL vive em `net.http_request_queue`, que o pg_net apaga ao processar o
-- pedido. Logo depois do processamento a resposta fica orfa e o JOIN usado
-- em `20261205141000_r8_cron_http_failure.sql` nao casa nada -- em Postgres
-- local, 1 resposta gravada e 0 casadas com a fila vazia. Efeito: erro
-- 401/500 da edge function continua invisivel na saude das rotinas.
--
-- Correcao em duas partes, ambas ja embutidas na funcao reescrita naquela
-- migration: `app_private.enfileirar_cron` grava `{"_cron_funcao":"<nome>"}`
-- no corpo do pedido (o corpo fica guardado na resposta) e a leitura prefere
-- esse rotulo, caindo para a fila quando o pedido e antigo. Esta migration
-- troca o comando dos jobs que chamam edge function por um que usa o
-- enfileirador; o segredo continua fora do comando, lido de
-- app_private.runtime_config no momento da execucao.
--
-- GUARDA (26/12/2026): `enfileirar_cron` entrou na 20261205141000 depois de ela ja estar
-- aplicada, entao um banco que ja a tinha (producao) nao tem a funcao. Sem esta guarda as 16
-- rotinas passariam a chamar uma funcao inexistente e parariam todas, em silencio. Regras:
--   * sem a funcao, nada e convertido;
--   * so converte rotina de corpo vazio e sem outro parametro: o enfileirador nao recebe
--     corpo nem tempo limite, e os relatorios (diario, semanal, mensal) e o calculo de
--     ranking (120 s) perderiam os deles.
--
-- Nenhum dado e apagado: so `cron.alter_job(command := ...)`. Rotinas que nao
-- chamam edge function ficam intactas.

BEGIN;

DO $$
DECLARE
  v_job   record;
  v_novo  text;
  v_total integer := 0;
BEGIN
  IF to_regprocedure('app_private.enfileirar_cron(text,jsonb)') IS NULL THEN
    RAISE NOTICE 'AT.50: app_private.enfileirar_cron nao existe neste banco; nenhuma rotina alterada';
    RETURN;
  END IF;

  FOR v_job IN
    SELECT jobid, command
      FROM cron.job
     WHERE command LIKE '%net.http_post%'
       AND command ~ 'body\s*:=\s*''\{\}''::jsonb\s*\)\s*;?\s*$'
  LOOP
    -- Reconstroi o comando trocando so a chamada do pg_net: mesma URL, mesmos
    -- cabecalhos, corpo rotulado pelo enfileirador (que acrescenta o nome da
    -- funcao). O resto do comando (WHERE, PERFORM, SELECT ...) e preservado.
    v_novo := regexp_replace(
      v_job.command,
      'net\.http_post\(\s*url\s*:=\s*(.+?),\s*headers\s*:=\s*(.+?),\s*body\s*:=\s*[^)]*\)',
      E'app_private.enfileirar_cron(url := \\1, headers := \\2)'
    );

    -- Sem casamento (formato inesperado) ou ja convertido: nao mexe.
    CONTINUE WHEN v_novo = v_job.command OR v_novo NOT LIKE '%enfileirar_cron%';

    PERFORM cron.alter_job(job_id := v_job.jobid, command := v_novo);
    v_total := v_total + 1;
    RAISE NOTICE 'AT.50: job % passa pelo enfileirador', v_job.jobid;
  END LOOP;

  RAISE NOTICE 'AT.50: % rotina(s) convertida(s) para app_private.enfileirar_cron', v_total;
END $$;

COMMIT;
