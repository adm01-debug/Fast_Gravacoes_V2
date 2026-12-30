-- ============================================================================
-- A.4.111 — o cadastro de cliente, fornecedor, transportadora, produto e
-- colaborador deixa de ter duas verdades.
--
-- O Fast_Gravacoes_V2 guardava (ou passaria a guardar) cadastro próprio de:
--   * clientes, fornecedores e transportadoras -> Singu V2 (`companies`,
--     `contacts`; uma empresa é cliente/fornecedor/transportadora ao mesmo
--     tempo por `is_customer`/`is_supplier`/`is_carrier`);
--   * produtos e como podem ser personalizados -> Promo Gifts V4;
--   * colaboradores da Promo Brindes e cargos   -> Departamento Pessoal V3.
--
-- Cadastro editável aqui = duas verdades sobre o mesmo fornecedor. Esta
-- migration cria o ESPELHO somente leitura (`cadastros_espelho`), a tabela de
-- fontes (`cadastros_espelho_fontes`, para o coletor do lado de origem
-- registrar o que entregou) e os pontos de leitura usados pela tela:
--   * `executar_fonte_cadastros(origem)` — lê a fonte configurada e devolve
--     os registros crus; chamada pela edge `erp-api?action` POST
--     `/cadastros/snapshot`, que normaliza e grava;
--   * `buscar_cadastro_espelho(origem, termo)` — busca com segurança (sem
--     montar SQL), para os seletores de cliente/fornecedor/transportadora.
--
-- O espelho NÃO é editável pela aplicação: não há policy de INSERT/UPDATE/
-- DELETE para `authenticated`; só `service_role` (edge function) escreve.
--
-- `sync_agendamentos` também passa a aceitar 'cadastros', para o espelho
-- rodar sozinho como os outros syncs (INT-02).
--
-- Idempotente. Rollback:
--   drop function if exists public.buscar_cadastro_espelho(text, text, int);
--   drop function if exists public.executar_fonte_cadastros(text);
--   drop table if exists public.cadastros_espelho_fontes;
--   drop table if exists public.cadastros_espelho;
--   alter table public.sync_agendamentos drop constraint if exists sync_agendamentos_integracao_check;
--   alter table public.sync_agendamentos add constraint sync_agendamentos_integracao_check
--     check (integracao in ('bitrix24', 'erp'));
-- ============================================================================

BEGIN;

-- 1) Espelho -----------------------------------------------------------------

create table if not exists public.cadastros_espelho (
  id text primary key,
  origem text not null check (origem in (
    'singu_empresas', 'singu_contatos', 'promo_produtos', 'dp_colaboradores'
  )),
  id_origem text not null,
  nome text,
  documento text,
  papeis text[] not null default '{}',
  detalhe jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz,
  sincronizado_em timestamptz not null default now(),
  constraint cadastros_espelho_id_origem_uk unique (origem, id_origem)
);

comment on table public.cadastros_espelho is
  'Espelho somente leitura de cadastros de outros sistemas. A fonte é Singu V2 (empresas/contatos), Promo Gifts V4 (produtos) e Departamento Pessoal V3 (colaboradores). Não editar aqui: a alteração se faz na origem e volta pelo sync.';
comment on column public.cadastros_espelho.papeis is
  'Papéis da empresa no Singu: cliente, fornecedor, transportadora. Um mesmo registro pode ter mais de um.';
comment on column public.cadastros_espelho.documento is
  'CNPJ/CPF/SKU conforme a origem, só dígitos quando documento fiscal.';
comment on column public.cadastros_espelho.sincronizado_em is
  'Quando o Fast_Gravacoes_V2 copiou o registro (≠ atualizado_em da origem).';

create index if not exists idx_cadastros_espelho_origem_nome
  on public.cadastros_espelho (origem, nome);
create index if not exists idx_cadastros_espelho_documento
  on public.cadastros_espelho (documento);
create index if not exists idx_cadastros_espelho_papeis
  on public.cadastros_espelho using gin (papeis);

-- 2) Fontes -------------------------------------------------------------------

create table if not exists public.cadastros_espelho_fontes (
  origem text primary key check (origem in (
    'singu_empresas', 'singu_contatos', 'promo_produtos', 'dp_colaboradores'
  )),
  descricao text not null,
  registros jsonb not null default '[]'::jsonb,
  total int not null default 0,
  entregue_em timestamptz not null default now()
);

comment on table public.cadastros_espelho_fontes is
  'Último lote entregue pelo sistema de origem. O coletor de cada origem (Singu V2, Promo Gifts V4, DP V3) grava aqui; o Fast_Gravacoes_V2 nunca inventa cadastro.';

insert into public.cadastros_espelho_fontes (origem, descricao) values
  ('singu_empresas',    'Singu V2 — companies (clientes, fornecedores e transportadoras)'),
  ('singu_contatos',    'Singu V2 — contacts (contatos das empresas)'),
  ('promo_produtos',    'Promo Gifts V4 — produtos e técnicas de personalização'),
  ('dp_colaboradores',  'Departamento Pessoal V3 — colaboradores da Promo Brindes e cargos')
on conflict (origem) do update set descricao = excluded.descricao;

-- 3) RLS ----------------------------------------------------------------------

alter table public.cadastros_espelho enable row level security;
alter table public.cadastros_espelho_fontes enable row level security;

grant select on public.cadastros_espelho to authenticated, service_role;
grant insert, update, delete on public.cadastros_espelho to service_role;

grant select on public.cadastros_espelho_fontes to service_role;

drop policy if exists "cadastros_espelho_leitura_operacional" on public.cadastros_espelho;
create policy "cadastros_espelho_leitura_operacional"
  on public.cadastros_espelho for select to authenticated
  using (
    app_private.has_role((select auth.uid()), 'admin'::app_role)
    or app_private.has_role((select auth.uid()), 'manager'::app_role)
    or app_private.has_role((select auth.uid()), 'coordinator'::app_role)
  );

-- 4) Leitura pela aplicação ---------------------------------------------------

create or replace function public.executar_fonte_cadastros(p_origem text default null)
returns table (origem text, registros jsonb, entregue_em timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
BEGIN
  -- Só service_role (edge com CRON_SECRET) e admin. Sem esta checagem um
  -- usuário logado qualquer leria o lote inteiro de cadastros de outro sistema.
  IF coalesce(auth.role(), '') <> 'service_role'
     AND NOT app_private.has_role((select auth.uid()), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT f.origem, f.registros, f.entregue_em
      FROM public.cadastros_espelho_fontes f
     WHERE p_origem IS NULL OR f.origem = p_origem;
END;
$$;

create or replace function public.buscar_cadastro_espelho(
  p_origem text,
  p_termo text default null,
  p_limite int default 20
)
returns table (id text, nome text, documento text, papeis text[], atualizado_em timestamptz)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  SELECT c.id, c.nome, c.documento, c.papeis, c.atualizado_em
    FROM public.cadastros_espelho c
   WHERE c.origem = p_origem
     AND (
       p_termo IS NULL
       OR p_termo = ''
       OR c.nome ILIKE '%' || p_termo || '%'
       OR c.documento LIKE '%' || regexp_replace(p_termo, '\D', '', 'g') || '%'
     )
   ORDER BY c.nome
   LIMIT greatest(1, least(coalesce(p_limite, 20), 100));
$$;

comment on function public.buscar_cadastro_espelho(text, text, int) is
  'Busca no espelho por nome ou documento. Usado pelos seletores de cliente/fornecedor/transportadora — a fonte continua sendo o Singu V2.';

grant execute on function public.executar_fonte_cadastros(text) to service_role, authenticated;
grant execute on function public.buscar_cadastro_espelho(text, text, int) to authenticated, service_role;

-- 5) O espelho entra na agenda de sync (INT-02) --------------------------------

alter table public.sync_agendamentos
  drop constraint if exists sync_agendamentos_integracao_check;

alter table public.sync_agendamentos
  add constraint sync_agendamentos_integracao_check
  check (integracao in ('bitrix24', 'erp', 'cadastros'));

COMMIT;