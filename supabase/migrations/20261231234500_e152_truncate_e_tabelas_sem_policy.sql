-- E152 - As regras de acesso permissivas que anulavam as finas.
--
-- Furo medido em producao em 30/12/2026 (Management API, so leitura):
--   1) 14 tabelas tinham TRUNCATE concedido a `authenticated`. TRUNCATE NAO passa por
--      Row Level Security: qualquer usuario logado apagava a tabela inteira.
--      Reproduzido em copia fiel: um OPERADOR (role operator) zerou
--      cadastros_espelho_fontes com um TRUNCATE, mesmo com RLS ligada e 0 policies.
--   2) 7 tabelas internas estavam com RLS ligada e ZERO policies. Sem policy nao ha
--      escrita legitima; elas existem porque o grant abriu a porta e o RLS fechou tudo.
--      Quem escreve nelas e funcao SECURITY DEFINER (dono), que continua funcionando.
--
-- O que muda:
--   * TRUNCATE sai de authenticated/anon em TODAS as tabelas de public. Nenhuma tela
--     chama TRUNCATE; a limpeza de fila e feita por rota/RPC de servidor.
--   * As 7 tabelas ganham policy de leitura apenas para o proprio dono/gestao, e o
--     INSERT/UPDATE/DELETE fica com o servidor (SECURITY DEFINER / service_role).
--   * cadastros_espelho e cadastros_espelho_fontes passam a exigir papel de gestao
--     para LER (hoje qualquer usuario logado le a copia inteira do cadastro).
--
-- Idempotente: pode rodar de novo sem efeito colateral.

begin;

-- 1) TRUNCATE nao pode existir para quem nao e dono da tabela.
do $$
declare
  r record;
begin
  for r in
    select c.relname, p.grantee::regrole::text as papel
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(c.relacl) p
     where n.nspname = 'public'
       and c.relkind = 'r'
       and p.privilege_type = 'TRUNCATE'
       and p.grantee::regrole::text in ('authenticated', 'anon')
  loop
    execute format('revoke truncate on table public.%I from %I', r.relname, r.papel);
    raise notice 'E152: truncate revogado de % para %', r.papel, r.relname;
  end loop;
end $$;

-- 2) copia do cadastro: leitura so pela gestao.
drop policy if exists cadastros_espelho_le_gestao on public.cadastros_espelho;
create policy cadastros_espelho_le_gestao
  on public.cadastros_espelho
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));

drop policy if exists cadastros_espelho_fontes_le_gestao on public.cadastros_espelho_fontes;
create policy cadastros_espelho_fontes_le_gestao
  on public.cadastros_espelho_fontes
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));

-- 3) tabelas internas: leitura pelo proprio dono, gestao ve o conjunto.
drop policy if exists contratos_produzidos_le on public.contratos_produzidos;
create policy contratos_produzidos_le
  on public.contratos_produzidos
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));

drop policy if exists evento_destinos_le on public.evento_destinos;
create policy evento_destinos_le
  on public.evento_destinos
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));

drop policy if exists evento_inbox_le on public.evento_inbox;
create policy evento_inbox_le
  on public.evento_inbox
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));

drop policy if exists evento_inbox_erros_le on public.evento_inbox_erros;
create policy evento_inbox_erros_le
  on public.evento_inbox_erros
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));

drop policy if exists evento_publicacao_falha_le on public.evento_publicacao_falha;
create policy evento_publicacao_falha_le
  on public.evento_publicacao_falha
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));

drop policy if exists outbox_le on public.outbox;
create policy outbox_le
  on public.outbox
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));

drop policy if exists outbox_entregas_le on public.outbox_entregas;
create policy outbox_entregas_le
  on public.outbox_entregas
  for select
  to authenticated
  using (app_private.has_role((select auth.uid()), 'coordinator'::app_role)
      or app_private.has_role((select auth.uid()), 'manager'::app_role)
      or app_private.has_role((select auth.uid()), 'admin'::app_role));


-- 4) tarefa de embalagem: o operador so mexe no que e dele.
-- A policy "Operador conclui tarefas de embalagem" (UPDATE, so papel) nao olhava o
-- dono: o operador alterava a tarefa de qualquer colega. Coordenacao e gestao
-- continuam com "Staff manage all packaging tasks" (ALL), que e proposital.
drop policy if exists "Operador conclui tarefas de embalagem" on public.packaging_tasks;
create policy "Operador conclui tarefas de embalagem"
  on public.packaging_tasks
  for update
  to authenticated
  using (
    app_private.has_role((select auth.uid()), 'operator'::app_role)
    and (assigned_to is null or assigned_to = (select auth.uid()))
  )
  with check (
    app_private.has_role((select auth.uid()), 'operator'::app_role)
    and (assigned_to is null or assigned_to = (select auth.uid()))
  );

commit;
