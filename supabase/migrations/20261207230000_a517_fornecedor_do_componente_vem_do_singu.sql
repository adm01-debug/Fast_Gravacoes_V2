-- ============================================================================
-- A.5.17 — o fornecedor do componente de lote era texto livre.
--
-- `lot_components.supplier` nasceu como string digitada em
-- src/components/traceability/LotComponentsTab.tsx:21,31. Com a empresa vindo
-- do Singu V2 (espelho `cadastros_espelho`, origem `singu_empresas`), digitar
-- o nome aqui cria a segunda verdade sobre o mesmo fornecedor: o mesmo
-- insumo pode aparecer como "Tintas ABC", "Tintas ABC Ltda" e "tintas abc"
-- no histórico, e trocar o nome na origem nunca chega nesta tela.
--
-- Mesmo desenho da transportadora (20261207200000_g21):
--   * `id_origem` guarda a ligação com o registro do espelho;
--   * `supplier` continua existindo, mas passa a ser CÓPIA do nome no Singu,
--     mantida pelo trigger — não é editada à mão;
--   * o trigger também reescreve as linhas históricas quando o espelho muda,
--     para o rastreio apontar sempre ao nome vigente.
--
-- Nada é apagado: registro antigo sem ligação continua legível, só não é
-- mais gravado pelo formulário.
--
-- Idempotente. Rollback:
--   drop trigger if exists trg_sync_fornecedor_componente on public.cadastros_espelho;
--   drop function if exists public.sincronizar_fornecedor_componente();
--   drop index if exists idx_lot_components_id_origem_fornecedor;
--   alter table public.lot_components drop column if exists id_origem_fornecedor;
-- ============================================================================

BEGIN;

alter table public.lot_components
  add column if not exists id_origem_fornecedor text;

comment on column public.lot_components.id_origem_fornecedor is
  'id do registro em public.cadastros_espelho (origem singu_empresas). A fonte do cadastro do fornecedor é o Singu V2.';

create index if not exists idx_lot_components_id_origem_fornecedor
  on public.lot_components (id_origem_fornecedor);

comment on column public.lot_components.supplier is
  'Cópia do nome do fornecedor no Singu V2 (mantida pelo trigger sincronizar_fornecedor_componente). Não editar à mão.';

create or replace function public.sincronizar_fornecedor_componente()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
BEGIN
  -- Só reage a empresas do Singu: produto (promo_produtos) e colaborador
  -- (dp_colaboradores) não são fornecedor de insumo.
  IF NEW.origem <> 'singu_empresas' THEN
    RETURN NEW;
  END IF;

  -- A empresa precisa ser fornecedor no Singu (`is_supplier`, exposto como
  -- papel 'fornecedor' pelo normalizador). Cliente que não é fornecedor não
  -- pode virar fornecedor de insumo por engano.
  IF NOT ('fornecedor' = ANY (coalesce(NEW.papeis, '{}'::text[]))) THEN
    RETURN NEW;
  END IF;

  UPDATE public.lot_components
     SET supplier = NEW.nome
   WHERE id_origem_fornecedor = NEW.id
     AND supplier IS DISTINCT FROM NEW.nome;

  RETURN NEW;
END;
$$;

comment on function public.sincronizar_fornecedor_componente() is
  'A.5.17: mantém lot_components.supplier igual ao nome do fornecedor no Singu V2.';

-- AFTER porque a linha do espelho precisa existir; UPDATE do próprio espelho
-- é o que a edge erp-api faz, então o trigger acompanha.
drop trigger if exists trg_sync_fornecedor_componente on public.cadastros_espelho;
create trigger trg_sync_fornecedor_componente
after insert or update of nome, papeis
on public.cadastros_espelho
for each row execute function public.sincronizar_fornecedor_componente();

COMMIT;
