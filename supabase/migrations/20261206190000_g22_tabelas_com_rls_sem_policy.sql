-- G22: 18 tabelas com RLS ligada e nenhuma policy.
--
-- RLS ligada sem policy significa que ninguem le nem grava - nem o admin.
-- Nove delas tem consumidor no front (archived_jobs, audit_log, backup_logs,
-- erp_api_keys, packaging_defects, packaging_tasks, tpm_executions,
-- webhook_deliveries, webhook_endpoints), ou seja, telas que abrem vazias ou
-- em erro em producao. As demais sao de leitura por staff/operacao.
--
-- Gerado por scripts/check-rls-cobertura.mjs; rodar o script depois de cada
-- migration nova para pegar tabela que nascer com RLS e sem policy.

-- ---------------------------------------------------------------------------
-- 1. Leitura e escrita por staff (coordinator, manager, admin)
-- ---------------------------------------------------------------------------
DO $bloco$
DECLARE
  v_tabela text;
  v_tabelas text[] := ARRAY[
    'archived_jobs',
    'audit_log',
    'backup_logs',
    'cron_health_history',
    'cron_p95_daily',
    'edge_health_history',
    'erp_api_keys',
    'packaging_defects',
    'packaging_tasks',
    'sync_agendamentos',
    'system_metrics',
    'technical_sheet_audit_logs',
    'tpm_executions',
    'webhook_deliveries',
    'webhook_endpoints'
  ];
BEGIN
  FOREACH v_tabela IN ARRAY v_tabelas LOOP
    IF to_regclass('public.' || v_tabela) IS NULL THEN
      CONTINUE;
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS "Staff le %1$s" ON public.%1$I', v_tabela);
    EXECUTE format(
      'CREATE POLICY "Staff le %1$s" ON public.%1$I FOR SELECT TO authenticated USING (public.is_staff())',
      v_tabela
    );

    EXECUTE format('DROP POLICY IF EXISTS "Staff grava %1$s" ON public.%1$I', v_tabela);
    EXECUTE format(
      'CREATE POLICY "Staff grava %1$s" ON public.%1$I FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff())',
      v_tabela
    );
  END LOOP;
END
$bloco$;

-- ---------------------------------------------------------------------------
-- 2. Operador precisa ver e concluir as tarefas e registrar os defeitos
--    do proprio turno; staff ja tem acesso total pelo bloco acima.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Operador le tarefas de embalagem" ON public.packaging_tasks;
CREATE POLICY "Operador le tarefas de embalagem"
  ON public.packaging_tasks FOR SELECT
  TO authenticated
  USING (app_private.has_role(auth.uid(), 'operator'));

DROP POLICY IF EXISTS "Operador conclui tarefas de embalagem" ON public.packaging_tasks;
CREATE POLICY "Operador conclui tarefas de embalagem"
  ON public.packaging_tasks FOR UPDATE
  TO authenticated
  USING (app_private.has_role(auth.uid(), 'operator'))
  WITH CHECK (app_private.has_role(auth.uid(), 'operator'));

DROP POLICY IF EXISTS "Operador registra defeito" ON public.packaging_defects;
CREATE POLICY "Operador registra defeito"
  ON public.packaging_defects FOR INSERT
  TO authenticated
  WITH CHECK (app_private.has_role(auth.uid(), 'operator'));

DROP POLICY IF EXISTS "Operador le os defeitos que registrou" ON public.packaging_defects;
CREATE POLICY "Operador le os defeitos que registrou"
  ON public.packaging_defects FOR SELECT
  TO authenticated
  USING (app_private.has_role(auth.uid(), 'operator'));

-- ---------------------------------------------------------------------------
-- 3. Relato de violacao de CSP vem do proprio navegador do usuario logado,
--    entao qualquer autenticado pode inserir; leitura continua so staff.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Usuario relata violacao de CSP" ON public.csp_violation_reports;
CREATE POLICY "Usuario relata violacao de CSP"
  ON public.csp_violation_reports FOR INSERT
  TO authenticated
  WITH CHECK (true);