-- ============================================================================
-- F-123 (auditoria #499, seção A.4): envio cancelado sem motivo.
--  O cancelamento era um clique que só trocava o status. Nenhum lugar guardava
--  POR QUE o envio foi cancelado, então a transportadora não tinha o que
--  informar no rastreio e o financeiro não sabia se o frete era recuperável.
--
--  Não cria coluna: o motivo entra em shipments.notes, que já existe e já é
--  exibido em "Detalhes do Envio". A regra vale no banco para que qualquer
--  caminho (modal, menu rápido, script) passe por ela.
-- ============================================================================

-- Assinatura nova. Mantém a antiga por compatibilidade durante a transição.
create or replace function public.update_shipment_status(
  p_shipment_id uuid,
  p_status text,
  p_reason text default null
)
returns text  -- 'ok' | 'blocked' | erro (exception)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_job_id uuid;
  v_current_status text;
  v_blocked boolean := false;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;

  -- Só staff (coordenador/gerente/admin) altera envio; operador não.
  if not (
    public.has_role(v_uid, 'coordinator')
    or public.has_role(v_uid, 'manager')
    or public.has_role(v_uid, 'admin')
  ) then
    raise exception 'Sem permissão para alterar envio';
  end if;

  select job_id, status into v_job_id, v_current_status
    from public.shipments
   where id = p_shipment_id;
  if not found then
    raise exception 'Envio não encontrado';
  end if;

  -- F-123: cancelar (ou devolver) exige motivo. Vale só na mudança de status,
  -- para não travar correção de rastreio de um envio já cancelado.
  if p_status in ('cancelled', 'returned')
     and p_status is distinct from v_current_status
     and v_reason is null
  then
    raise exception 'Informe o motivo do cancelamento';
  end if;

  -- Bloqueio de negócio (thread 12): despacho de job com embalagem em espera
  -- não pode seguir para in_transit. Regra vale mesmo se o job estiver
  -- cancelado (on_hold criado por cancelamento). A mesma retenção vale para
  -- avanço direto para delivered de um envio que ainda não despachou:
  -- entregar sem passar pelo despacho burlaria a espera da embalagem.
  -- Envios já despachados (in_transit) podem ser entregues normalmente.
  -- Pedidos que repetem o status atual são operações sem mudança (correção
  -- de rastreio/frete) e nunca são bloqueados, mesmo se a embalagem retiver.
  if v_job_id is not null
     and p_status is distinct from v_current_status
  then
    -- delivered: bloqueia apenas transição vinda de um status pré-despacho.
    if p_status = 'in_transit'
       or (p_status = 'delivered' and v_current_status <> 'in_transit')
    then
      if exists (
        select 1 from public.packaging_tasks
         where job_id = v_job_id
           and status = 'on_hold'
      ) then
        v_blocked := true;
      end if;
    end if;
  end if;

  if v_blocked then
    -- mantém o status atual (não muda envios já despachados); retorna blocked
    return 'blocked';
  end if;

  -- Flag para o trigger trg_prevent_hold_shipment_update não barrar a RPC.
  perform set_config('app.f010_shipment_rpc', 'on', true);
  update public.shipments
     set status = p_status,
         -- Registra o motivo junto ao histórico do envio. Mantém observação
         -- anterior quando houver, para não apagar o que já estava lá.
         notes = case
                   when v_reason is null then notes
                   when nullif(btrim(coalesce(notes, '')), '') is null then
                     case when p_status = 'cancelled'
                          then 'Cancelado: ' else 'Devolvido: ' end || v_reason
                   else notes || E'\n' ||
                     case when p_status = 'cancelled'
                          then 'Cancelado: ' else 'Devolvido: ' end || v_reason
                 end
   where id = p_shipment_id;
  perform set_config('app.f010_shipment_rpc', 'off', true);
  return 'ok';
end;
$$;

grant execute on function public.update_shipment_status(uuid, text, text) to authenticated;

-- A versão de 2 argumentos passa a delegar, para não duplicar a regra.
create or replace function public.update_shipment_status(
  p_shipment_id uuid,
  p_status text
)
returns text
language sql
security definer
set search_path = public
as $$
  select public.update_shipment_status(p_shipment_id, p_status, null)
$$;

grant execute on function public.update_shipment_status(uuid, text) to authenticated;
