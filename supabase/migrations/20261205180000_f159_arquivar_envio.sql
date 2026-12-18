-- ============================================================================
-- F-159 (auditoria #499, A.4): /logistica so sabia criar e editar.
--  A tela listava todo envio desde sempre; envio entregue ha meses continuava
--  na lista e engordava as somas de custo. O menu nao oferecia nem arquivar
--  nem excluir, entao o historico do modulo nunca era podado por caminho seguro.
--
--  Escolha: arquivar (soft), nunca DELETE. shipments tem shipment_tracking_events
--  com ON DELETE CASCADE e a trilha de auditoria do modulo referencia o envio —
--  apagar a linha apagaria a prova do que aconteceu com a remessa.
-- ============================================================================

alter table public.shipments
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references auth.users(id);

comment on column public.shipments.archived_at is
  'Quando o envio saiu da lista operacional. NULL = ativo na lista.';
comment on column public.shipments.archived_by is
  'Staff que arquivou o envio (F-159).';

create index if not exists shipments_active_created_idx
  on public.shipments (created_at desc)
  where archived_at is null;

-- Arquivar/desarquivar exige staff (mesma regra de quem altera o envio).
create or replace function public.archive_shipment(
  p_shipment_id uuid,
  p_archived boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;

  if not (
    public.has_role(v_uid, 'coordinator')
    or public.has_role(v_uid, 'manager')
    or public.has_role(v_uid, 'admin')
  ) then
    raise exception 'Sem permissão para arquivar envio';
  end if;

  update public.shipments
     set archived_at = case when p_archived then now() else null end,
         archived_by = case when p_archived then v_uid else null end
   where id = p_shipment_id;

  if not found then
    raise exception 'Envio não encontrado';
  end if;
end;
$$;

grant execute on function public.archive_shipment(uuid, boolean) to authenticated;
revoke execute on function public.archive_shipment(uuid, boolean) from anon;
