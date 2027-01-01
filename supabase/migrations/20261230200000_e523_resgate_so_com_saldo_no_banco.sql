-- ============================================================================
-- E523 ? resgate de premio s? com saldo, validado NO BANCO
-- ============================================================================
-- Defeito medido em producao (ensaio copiado do ar, 30/12):
--
-- 1. `resgatar_recompensa` (GAM-01) FALHA SEMPRE. Ela foi escrita com
--    `returns table (id uuid, points_spent integer, status text)` e, dentro do
--    plpgsql, esses nomes viram variaveis. A consulta
--        select cost_points, coalesce(stock,0) into v_custo, v_estoque
--          from gamification_rewards where id = p_reward_id
--    passa a ser ambigua ("column reference \"id\" is ambiguous") e estoura em
--    TODA chamada, antes de conferir saldo. Na tela isso vira o toast
--    "column reference \"id\" is ambiguous" no lugar de "Saldo insuficiente".
--
-- 2. A gravacao direta na tabela FURA a conta. A policy de INSERT so confere
--    `auth.uid() = user_id`:
--        insert into reward_redemptions (user_id, reward_id, points_spent, status)
--        values (<eu mesmo>, <premio caro>, 1000000, 'pending');   -- passava
--        values (<eu mesmo>, <premio caro>, 0,       'pending');   -- passava
--    O operador escolhia quanto ia gastar ? inclusive zero ? e o saldo nunca
--    era consultado.
--
-- Correcao:
--   a) `resgatar_recompensa` reescrita com nomes qualificados (t.id) e a
--      variavel de retorno renomeada, para nao colidir. Mesma assinatura,
--      mesma regra (saldo travado + estoque + um comando so).
--   b) Gatilho BEFORE INSERT/UPDATE em `reward_redemptions`: a conta do saldo
--      passa a valer para QUALQUER caminho de escrita, inclusive gravacao
--      direta. `points_spent` e `reward_id` nao podem ser inventados pelo
--      cliente: o valor e o custo real do premio; saldo e estoque sao
--      conferidos no mesmo comando.
--
-- Idempotente (CREATE OR REPLACE + DROP TRIGGER IF EXISTS).
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_e523_resgate_so_com_saldo ON public.reward_redemptions;
--   DROP FUNCTION IF EXISTS public.e523_validar_resgate();
--   (a funcao resgatar_recompensa volta a versao anterior do repositorio)
-- ============================================================================

create or replace function public.resgatar_recompensa(p_reward_id uuid)
returns table (id uuid, points_spent integer, status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_user_id uuid := auth.uid();
  v_custo   integer;
  v_estoque integer;
  v_saldo   bigint;
  v_id      uuid;
begin
  if v_user_id is null then
    raise exception 'Precisa estar logado para resgatar.' using errcode = '42501';
  end if;

  -- Trava o premio antes de ler custo/estoque: impede que duas sessoes com
  -- estoque 1 levem as duas. `t.id` qualificado porque `id` e tambem o nome
  -- de saida da funcao (foi exatamente isso que quebrou a GAM-01).
  select t.cost_points, coalesce(t.stock, 0)
    into v_custo, v_estoque
    from public.gamification_rewards t
   where t.id = p_reward_id
   for update;

  if not found then
    raise exception 'Premio nao encontrado.' using errcode = 'P0002';
  end if;

  -- -1 = sem limite, 0 = esgotado, acima de 0 = quantos restam.
  -- Os cinco premios cadastrados estao em -1: tratar -1 como esgotado tirava
  -- do ar TODO resgate pela tela (medido na #1376).
  if coalesce(v_estoque, 0) = 0 then
    raise exception 'Este premio esta esgotado.' using errcode = 'P0001';
  end if;

  -- Trava o extrato do operador. Linhas inexistentes nao travam, por isso a
  -- trava e feita tambem no proprio premio acima (sempre existe).
  perform 1 from public.operator_achievements a
   where a.operator_id = v_user_id
   for update;

  select coalesce(sum(a.points), 0)
    into v_saldo
    from public.operator_achievements a
   where a.operator_id = v_user_id;

  v_saldo := v_saldo - coalesce((
    select sum(r.points_spent)
      from public.reward_redemptions r
     where r.user_id = v_user_id
       and r.status is distinct from 'cancelled'
  ), 0);

  if v_saldo < v_custo then
    raise exception 'Saldo insuficiente. Voce tem % pontos, mas este resgate custa %.',
      greatest(v_saldo, 0), v_custo using errcode = 'P0001';
  end if;

  insert into public.reward_redemptions as rr (user_id, reward_id, points_spent, status)
  values (v_user_id, p_reward_id, v_custo, 'pending')
  returning rr.id into v_id;

  -- Baixa de estoque so quando ha limite (stock > 0). Em -1 nao mexe.
  update public.gamification_rewards g
     set stock = g.stock - 1
   where g.id = p_reward_id and g.stock > 0;

  return query select v_id, v_custo, 'pending'::text;
end;
$fn$;

comment on function public.resgatar_recompensa(uuid) is
  'Resgata um premio com o saldo travado na mesma transacao (GAM-01/E523). Recusa saldo insuficiente ou estoque zerado.';

revoke all on function public.resgatar_recompensa(uuid) from public, anon;
grant execute on function public.resgatar_recompensa(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Ninguem grava na tabela pelo app: pedir e resgatar_recompensa(), decidir e
-- decidir_resgate(). Sem isso a tela de aprovacao mudava o status de qualquer
-- resgate de qualquer pessoa (vinha da #1376).
-- ----------------------------------------------------------------------------
drop policy if exists "Users can create redemptions" on public.reward_redemptions;
drop policy if exists "Coordenacao aprova resgates" on public.reward_redemptions;
revoke all on public.reward_redemptions from public, anon, authenticated;
grant select on public.reward_redemptions to authenticated;

-- ----------------------------------------------------------------------------
-- A trava que vale para qualquer caminho de escrita
-- ----------------------------------------------------------------------------
create or replace function public.e523_validar_resgate()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_custo   integer;
  v_estoque integer;
  v_saldo   bigint;
  v_gasto   bigint;
begin
  -- O custo vem do premio, nunca do cliente.
  select t.cost_points, coalesce(t.stock, 0)
    into v_custo, v_estoque
    from public.gamification_rewards t
   where t.id = new.reward_id;

  if not found then
    raise exception 'Premio nao encontrado.' using errcode = 'P0002';
  end if;

  -- O preco so e conferido no INSERT: um resgate ja feito guarda o custo da
  -- epoca. Se o premio mudar de preco depois, a aprovacao e o cancelamento
  -- usam new.points_spent, nao o preco atual.
  if tg_op = 'INSERT' then
    if new.points_spent is distinct from v_custo then
      raise exception 'Este premio custa % pontos; nao e possivel resgatar por %.',
        v_custo, new.points_spent using errcode = 'P0001';
    end if;

    -- -1 = sem limite: nao bloqueia.
    if coalesce(v_estoque, 0) = 0 then
      raise exception 'Este premio esta esgotado.' using errcode = 'P0001';
    end if;
  end if;

  -- Resgate cancelado nao consome saldo; ao sair de 'cancelled' ele volta a
  -- consumir, e a conta abaixo ja pega isso.
  -- O estoque volta ao cancelar e sai de novo quando o resgate e reaberto
  -- (pending/approved), mesmo que a escrita venha direto na tabela.
  if tg_op = 'UPDATE' and new.reward_id = old.reward_id and new.status is distinct from old.status then
    if new.status = 'cancelled' and coalesce(old.status, '') <> 'cancelled' then
      update public.gamification_rewards g set stock = g.stock + 1
       where g.id = new.reward_id and g.stock >= 0;
    elsif coalesce(new.status, '') <> 'cancelled' and old.status = 'cancelled' then
      update public.gamification_rewards g set stock = g.stock - 1
       where g.id = new.reward_id and g.stock > 0;
    end if;
  end if;

  if coalesce(new.status, '') = 'cancelled' then
    return new;
  end if;

  select coalesce(sum(a.points), 0)
    into v_saldo
    from public.operator_achievements a
   where a.operator_id = new.user_id;

  select coalesce(sum(r.points_spent), 0)
    into v_gasto
    from public.reward_redemptions r
   where r.user_id = new.user_id
     and r.status is distinct from 'cancelled'
     and r.id is distinct from new.id;

  v_saldo := v_saldo - v_gasto;

  if tg_op = 'UPDATE' then
    v_custo := new.points_spent;
  end if;

  if v_saldo < v_custo then
    raise exception 'Saldo insuficiente. % tem % pontos, mas este resgate custa %.',
      'o operador', greatest(v_saldo, 0), v_custo using errcode = 'P0001';
  end if;

  return new;
end;
$fn$;

revoke all on function public.e523_validar_resgate() from public, anon, authenticated;

drop trigger if exists trg_e523_resgate_so_com_saldo on public.reward_redemptions;

create trigger trg_e523_resgate_so_com_saldo
before insert or update on public.reward_redemptions
for each row
execute function public.e523_validar_resgate();

comment on function public.e523_validar_resgate() is
  'E523: saldo e custo do premio conferidos em qualquer escrita em reward_redemptions, inclusive gravacao direta na tabela.';

-- ----------------------------------------------------------------------------
-- Decisao do resgate pela coordenacao (a tela usa esta funcao desde a E523).
-- Em producao nao existia: a tela aprovava/recusava gravando direto na tabela,
-- sem conferir papel, sem recusar o proprio pedido e sem devolver o estoque.
-- Trazida da #1376 (copilot/resgata-1365-migrations-261229-2240).
-- ----------------------------------------------------------------------------
create or replace function public.decidir_resgate(p_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  r public.reward_redemptions%rowtype;
begin
  if v_uid is null
     or not (app_private.has_role(v_uid, 'coordinator'::public.app_role)
             or app_private.has_role(v_uid, 'manager'::public.app_role)
             or app_private.has_role(v_uid, 'admin'::public.app_role)) then
    raise exception 'So a coordenacao decide resgates.' using errcode = '42501';
  end if;

  if p_status is null or p_status not in ('approved', 'cancelled') then
    raise exception 'Decisao invalida.' using errcode = '22023';
  end if;

  select * into r from public.reward_redemptions where id = p_id for update;
  if not found then
    raise exception 'Resgate nao encontrado.' using errcode = 'P0002';
  end if;

  if r.user_id = v_uid then
    raise exception 'Quem pediu o resgate nao decide sobre ele.' using errcode = '42501';
  end if;

  if r.status <> 'pending' then
    raise exception 'Este resgate ja foi decidido.' using errcode = 'P0001';
  end if;

  -- O estoque e devolvido pelo gatilho trg_e523_resgate_so_com_saldo ao ver a
  -- troca de status, entao esta funcao nao mexe em gamification_rewards.
  update public.reward_redemptions set status = p_status where id = p_id;

  return p_status;
end;
$fn$;

revoke all on function public.decidir_resgate(uuid, text) from public, anon;
grant execute on function public.decidir_resgate(uuid, text) to authenticated;

comment on function public.decidir_resgate(uuid, text) is
  'E523: coordenador/gerente/admin aprova ou cancela um resgate pendente; nunca o proprio pedido. O estoque volta pelo gatilho.';
