-- eventos_destino_salvar sem p_max_tentativas gravava 8; o padrao declarado pelo
-- barramento (coluna evento_destinos.max_tentativas, E016) e 7. So o padrao do
-- parametro muda; destinos ja cadastrados ficam como estao.
-- O corpo e o de 20261231220000. O mesmo 8 esta no modelo do kit
-- (adm01-debug/promo-tarefas): enquanto nao for corrigido la, uma nova adocao do
-- kit traz o 8 de volta.
-- Volta: reaplicar a funcao de 20261231220000.

create or replace function public.eventos_destino_salvar(
  p_nome text,
  p_url text,
  p_tipos text[],
  p_segredo_env text,
  p_ativo boolean default true,
  p_max_tentativas int default 7
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := nullif(btrim(coalesce(p_nome, '')), '');
  v_tipo text;
begin
  if v_nome is null then
    raise exception 'nome_obrigatorio' using errcode = '22023';
  end if;
  if p_url is null
     or not (p_url ~ '^https://' or p_url ~ '^http://(localhost|127\.0\.0\.1)(:|/|$)') then
    raise exception 'url_invalida: % (https ou localhost/127.0.0.1)', p_url using errcode = '22023';
  end if;
  if p_tipos is null or cardinality(p_tipos) = 0 then
    raise exception 'tipos_obrigatorios' using errcode = '22023';
  end if;
  foreach v_tipo in array p_tipos loop
    if v_tipo is null or (v_tipo <> '*' and v_tipo !~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$') then
      raise exception 'tipo_invalido: %', v_tipo using errcode = '22023';
    end if;
  end loop;
  if p_segredo_env is null or p_segredo_env !~ '^PROMO_EVENTOS_[A-Z0-9_]+$' then
    raise exception 'segredo_env_invalido: %', p_segredo_env using errcode = '22023';
  end if;
  if p_max_tentativas is null or p_max_tentativas not between 1 and 20 then
    raise exception 'max_tentativas_invalido: %', p_max_tentativas using errcode = '22023';
  end if;

  insert into public.evento_destinos (nome, url, tipos, segredo_env, ativo, max_tentativas)
  values (v_nome, p_url, p_tipos, p_segredo_env, coalesce(p_ativo, true), p_max_tentativas)
  on conflict (nome) do update set
    url = excluded.url,
    tipos = excluded.tipos,
    segredo_env = excluded.segredo_env,
    ativo = excluded.ativo,
    max_tentativas = excluded.max_tentativas;
  return v_nome;
end;
$$;
revoke all on function public.eventos_destino_salvar(text, text, text[], text, boolean, int) from public, anon, authenticated;
grant execute on function public.eventos_destino_salvar(text, text, text[], text, boolean, int) to service_role;
