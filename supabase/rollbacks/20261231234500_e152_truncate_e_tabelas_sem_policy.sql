-- ============================================================================
-- Desfazer de 20261231234500_e152_truncate_e_tabelas_sem_policy.
--
-- Devolve o banco ao estado de producao medido em 01/01/2027 (Management API,
-- so leitura): TRUNCATE de volta para authenticated nas 14 tabelas que o tinham,
-- e as policies como estavam antes.
--
-- Nada de dado e apagado: o desfazer so mexe em GRANT e POLICY.
-- Os grants de TRUNCATE sao repostos apenas nas tabelas que HOJE estao sem ele;
-- as que ja tinham TRUNCATE nao sao tocadas, para nao abrir acesso onde nao existia.
--
-- Contem BEGIN/COMMIT para que uma recusa nao deixe o resto do script solto.
-- Rode com: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- 1) TRUNCATE volta para authenticated nas 14 tabelas da medicao.
do $$
declare
  r record;
begin
  for r in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'r'
       and c.relname in (
         'autonomous_checklist_templates',
         'autonomous_maintenance_checks',
         'cadastros_espelho',
         'cadastros_espelho_fontes',
         'crm_negocio_historico',
         'crm_negocios',
         'first_piece_approvals',
         'maintenance_sensor_readings',
         'sync_agendamentos',
         'technical_message_feedback',
         'technical_sheet_checklist_progress',
         'tpm_executions',
         'webhook_deliveries',
         'webhook_endpoints')
       and not has_table_privilege('authenticated', c.oid, 'TRUNCATE')
  loop
    execute format('grant truncate on table public.%I to authenticated', r.relname);
  end loop;
end $$;

-- 2) policies como estavam em producao.
drop policy if exists cadastros_espelho_le_gestao on public.cadastros_espelho;
drop policy if exists cadastros_espelho_leitura_operacional on public.cadastros_espelho;
create policy cadastros_espelho_leitura_operacional
  on public.cadastros_espelho
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'admin'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'coordinator'::app_role));

revoke truncate on table public.cadastros_espelho from authenticated;
revoke truncate on table public.cadastros_espelho_fontes from authenticated;

drop policy if exists cadastros_espelho_fontes_le_gestao on public.cadastros_espelho_fontes;
drop policy if exists contratos_produzidos_le on public.contratos_produzidos;
drop policy if exists evento_destinos_le on public.evento_destinos;
drop policy if exists evento_inbox_le on public.evento_inbox;
drop policy if exists evento_inbox_erros_le on public.evento_inbox_erros;
drop policy if exists evento_publicacao_falha_le on public.evento_publicacao_falha;
drop policy if exists outbox_le on public.outbox;
drop policy if exists outbox_entregas_le on public.outbox_entregas;

-- 3) tarefa de embalagem: volta a policy de producao, so por papel.
drop policy if exists "Operador conclui tarefas de embalagem" on public.packaging_tasks;
create policy "Operador conclui tarefas de embalagem"
  on public.packaging_tasks
  for update
  to authenticated
  using (app_private.has_role((select auth.uid()), 'operator'::app_role));

commit;
