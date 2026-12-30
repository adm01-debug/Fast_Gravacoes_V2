-- Etapa 090 (continuacao): fecha o EXECUTE implicito que ficou nos objetos
-- que ja existiam quando o padrao novo foi aplicado.
--
-- A migration 20261203240000_f090_fechar_padrao_anon.sql altera
-- ALTER DEFAULT PRIVILEGES, ou seja, so vale para objeto criado depois dela.
-- Ela mesma declara, nas linhas 26-33, que nao mexe em privilegio existente
-- de proposito. Resultado medido no snapshot de producao (origin/contexto,
-- docs/contexto/supabase/functions.md): 13 funcoes SECURITY DEFINER com
-- EXECUTE para anon, sendo get_public_tracking anon por projeto (pagina
-- publica de rastreio). Sobram 12 que nao deveriam ser alcancaveis por
-- visitante:
--
--   app_private.has_role            (ja revogada em app_private)
--   assign_packaging_task           packagingService.ts:  operador logado
--   check_and_notify_kpi_alert      useOEEAlerts.ts:       gestor logado
--   get_user_role                   resolve papel do usuario logado
--   has_any_active_role             AuditDataImportTab.tsx: admin logado
--   has_permission                  gate de RLS: so authenticated/service
--   increment_sheet_view_count      useRegisterSheetView.ts: logado
--   is_staff                        (ja fechada na etapa 086)
--   record_packaging_defect         packagingService.ts:  operador logado
--   rollup_cron_p95_daily           useCronP95Daily.ts:    admin logado
--   snapshot_cron_health            useCronHealthHistory:  admin logado
--   update_shipment_status          useLogistics.ts:       logado
--
-- Nenhuma delas e chamada por visitante: todas as 12 tem chamador em src/ e
-- esse chamador roda dentro da sessao autenticada. O grant de authenticated
-- e service_role e reafirmado abaixo para que a revogacao nao tire nada de
-- quem hoje usa.
--
-- Por que revogar de PUBLIC tambem: toda funcao nasce com `=X` (EXECUTE
-- implicito para PUBLIC) e anon herda dele. Revogar so de anon deixa a
-- funcao executavel do mesmo jeito -- a armadilha 1 documentada na f090.
--
-- Seguranca da operacao: REVOKE/GRANT nao apagam dado e nao alteram corpo de
-- funcao. A lista e conferida contra pg_proc antes de agir, entao rodar duas
-- vezes nao quebra nada e uma funcao ausente nao aborta a migration.

DO $migration$
DECLARE
  alvo text;
  alvos text[] := ARRAY[
    'public.assign_packaging_task',
    'public.check_and_notify_kpi_alert',
    'public.get_user_role',
    'public.has_any_active_role',
    'public.has_permission',
    'public.increment_sheet_view_count',
    'public.is_staff',
    'public.record_packaging_defect',
    'public.rollup_cron_p95_daily',
    'public.snapshot_cron_health',
    'public.update_shipment_status'
  ];
  assinatura text;
  fechadas int := 0;
  ausentes text[] := '{}';
BEGIN
  FOREACH alvo IN ARRAY alvos LOOP
    SELECT format('%s(%s)', alvo, pg_get_function_identity_arguments(p.oid))
      INTO assinatura
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname || '.' || p.proname = alvo
     ORDER BY p.oid
     LIMIT 1;

    IF assinatura IS NULL THEN
      ausentes := ausentes || alvo;
      CONTINUE;
    END IF;

    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', assinatura);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', assinatura);
    fechadas := fechadas + 1;
  END LOOP;

  RAISE NOTICE 'f090: % funcao(oes) fechada(s) para anon; ausentes: %',
    fechadas, COALESCE(array_to_string(ausentes, ', '), 'nenhuma');
END
$migration$;

-- Conferencia: o que sobrar de SECURITY DEFINER executavel por anon deve ser
-- get_public_tracking (anon por projeto) e app_private.has_role, que ja tem
-- revoke proprio nas migrations anteriores. Qualquer outra linha aqui e
-- pendencia nova.
DO $conferencia$
DECLARE
  sobras text;
BEGIN
  SELECT string_agg(n.nspname || '.' || p.proname, ', ' ORDER BY 1)
    INTO sobras
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname IN ('public', 'app_private')
     AND p.prosecdef
     AND NOT p.prorettype = 'trigger'::regtype
     AND has_function_privilege('anon', p.oid, 'EXECUTE')
     AND p.proname NOT IN ('get_public_tracking', 'has_role');

  IF sobras IS NOT NULL THEN
    RAISE WARNING 'f090: ainda executavel por anon apos a correcao: %', sobras;
  END IF;
END
$conferencia$;