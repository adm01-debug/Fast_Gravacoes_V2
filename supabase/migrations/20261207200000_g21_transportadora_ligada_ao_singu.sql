-- ============================================================================
-- A.4.111 (cont.) — a transportadora local deixa de carregar cadastro próprio.
--
-- `shipping_providers` nasceu com nome e contato digitados à mão. Com a
-- empresa vindo do Singu V2 (espelho `cadastros_espelho`), gravar esses
-- campos aqui é a segunda verdade sobre a mesma transportadora: trocar o
-- telefone no Singu deixava o Fast_Gravacoes_V2 com o telefone velho.
--
-- A tabela continua existindo porque ela é operacional (ativa/inativa, qual
-- transportadora cada envio usa) — o que sai é o dado cadastral:
--   * `id_origem` guarda a ligação com a empresa do Singu;
--   * `contact_info` passa a ser NOTA OPERACIONAL local (ex.: "portal de
--     rastreio X"), não o contato da empresa;
--   * um trigger puxa `name` do espelho sempre que o espelho muda, para as
--     telas que usam o nome (envio, histórico) nunca ficarem desatualizadas.
--
-- Nada é apagado: as colunas atuais continuam, só ganham dono definido.
--
-- Idempotente. Rollback:
--   drop trigger if exists trg_sync_nome_transportadora on public.cadastros_espelho;
--   drop function if exists public.sincronizar_nome_transportadora();
--   drop index if exists idx_shipping_providers_id_origem;
--   alter table public.shipping_providers drop column if exists id_origem;
-- ============================================================================

BEGIN;

alter table public.shipping_providers
  add column if not exists id_origem text;

comment on column public.shipping_providers.id_origem is
  'id do registro em public.cadastros_espelho (origem singu_empresas). Fonte do cadastro é o Singu V2.';

create index if not exists idx_shipping_providers_id_origem
  on public.shipping_providers (id_origem);

comment on column public.shipping_providers.name is
  'Cópia do nome da empresa no Singu V2 (mantida pelo trigger sincronizar_nome_transportadora). Não editar à mão.';
comment on column public.shipping_providers.contact_info is
  'Nota operacional local (portal, prazo, observação). O contato oficial da empresa fica no Singu V2.';

create or replace function public.sincronizar_nome_transportadora()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
BEGIN
  IF NEW.origem <> 'singu_empresas' THEN
    RETURN NEW;
  END IF;

  UPDATE public.shipping_providers
     SET name = coalesce(NEW.nome, name),
         updated_at = now()
   WHERE id_origem = NEW.id;

  RETURN NEW;
END;
$$;

comment on function public.sincronizar_nome_transportadora() is
  'Espelha o nome da empresa do Singu na transportadora local; mantém uma única verdade sobre a razão social.';

drop trigger if exists trg_sync_nome_transportadora on public.cadastros_espelho;
create trigger trg_sync_nome_transportadora
  after insert or update of nome on public.cadastros_espelho
  for each row
  execute function public.sincronizar_nome_transportadora();

COMMIT;