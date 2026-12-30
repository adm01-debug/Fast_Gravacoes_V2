-- Desfazer da porta indicadores-360 (20261230161000). Nao toca em dado de
-- negocio: as tres tabelas sao a propria porta (chaves, tabela de leitura e
-- funcao) e nasceram nesta leva. Se algum dia guardarem chave de consumidor,
-- conferir antes: o drop leva as linhas junto.
--
-- Volta: reaplicar 20261230161000_porta_indicadores_360_fast.sql.

begin;

drop function if exists public.indicadores_360_fast(text);
drop table if exists public.indicadores_360_fast;
drop table if exists public.indicadores_360_chaves;

commit;
