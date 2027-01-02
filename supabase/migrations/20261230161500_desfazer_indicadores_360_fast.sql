-- Desfazer da porta indicadores-360 (20261230161000). Nao toca em dado de
-- negocio: as duas tabelas sao a propria porta (chaves e tabela de leitura) e
-- nasceram nesta leva.
--
-- REGRA (ordem do dono, 30/12): nao se apaga historico nem configuracao viva.
-- Se houver chave de consumidor cadastrada, o desfazer RECUSA e nao mexe em
-- nada. Desative a chave primeiro (ou arquive-a) e so entao rode de novo.
--
-- Volta: reaplicar 20261230161000_porta_indicadores_360_fast.sql.

begin;

do $guarda$
declare
  v_chaves integer := 0;
begin
  if to_regclass('public.indicadores_360_chaves') is not null then
    execute 'select count(*) from public.indicadores_360_chaves' into v_chaves;
  end if;
  if v_chaves > 0 then
    raise exception
      'Desfazer recusado: % chave(s) de consumidor cadastrada(s) em indicadores_360_chaves. Nada foi apagado. Arquive ou remova as chaves antes de desfazer.',
      v_chaves
      using errcode = 'P0001';
  end if;
end;
$guarda$;

drop function if exists public.indicadores_360_fast(text);
drop table if exists public.indicadores_360_fast;
drop table if exists public.indicadores_360_chaves;

commit;
