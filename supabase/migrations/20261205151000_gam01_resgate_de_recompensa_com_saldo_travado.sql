-- ============================================================================
-- GAM-01 ? resgate de recompensa com saldo travado (etapa G9 da auditoria)
-- ============================================================================
-- Problema: o resgate roda em duas idas ao servidor ? SELECT do saldo, depois
-- INSERT do resgate. Dois cliques simultaneos (ou duas abas) leem o mesmo
-- saldo e gravam os dois resgates: da para gastar mais pontos do que se tem.
-- Conferir no navegador nunca fecha isso; a trava tem de estar junto da escrita.
--
-- `resgatar_recompensa` faz as tres coisas no mesmo comando do banco:
--   1. trava as linhas do operador (`FOR UPDATE`) ? o segundo clique espera;
--   2. recalcula o saldo ja com o primeiro resgate gravado;
--   3. recusa com mensagem clara quando o saldo nao cobre, ou quando o premio
--      esta esgotado (stock <= 0), sem gravar nada.
--
-- Saldo = SOMA(operator_achievements.points) ? SOMA(reward_redemptions.points_spent
-- com status <> 'cancelled'), exatamente a conta que a tela ja fazia.
--
-- SECURITY DEFINER com search_path fixo: o operador nao tem (e nao deve ter)
-- leitura ampla das tabelas; a funcao so devolve a propria linha criada.
-- A autorizacao e a sessao: p_user_id ignorado, o usuario vem de auth.uid().
--
-- Idempotente (CREATE OR REPLACE). Rollback:
--   DROP FUNCTION IF EXISTS public.resgatar_recompensa(uuid);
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
  -- estoque 1 levem as duas.
  select cost_points, coalesce(stock, 0)
    into v_custo, v_estoque
    from public.gamification_rewards
   where id = p_reward_id
   for update;

  if not found then
    raise exception 'Premio nao encontrado.' using errcode = 'P0002';
  end if;

  if coalesce(v_estoque, 0) <= 0 then
    raise exception 'Este premio esta esgotado.' using errcode = 'P0001';
  end if;

  -- Trava o extrato do operador. Linhas inexistentes nao travam, por isso a
  -- trava e feita tambem no proprio premio acima (sempre existe).
  perform 1 from public.operator_achievements
   where operator_id = v_user_id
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

  insert into public.reward_redemptions (user_id, reward_id, points_spent, status)
  values (v_user_id, p_reward_id, v_custo, 'pending')
  returning reward_redemptions.id into v_id;

  return query select v_id, v_custo, 'pending'::text;
end;
$fn$;

comment on function public.resgatar_recompensa(uuid) is
  'Resgata um premio com o saldo travado na mesma transacao (GAM-01). Recusa saldo insuficiente ou estoque zerado.';

revoke all on function public.resgatar_recompensa(uuid) from public, anon;
grant execute on function public.resgatar_recompensa(uuid) to authenticated;
